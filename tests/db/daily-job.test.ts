import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inTx, openDb, type Identity, type Tx } from "./harness";

vi.mock("server-only", () => ({}));

/*
 * Admin v2, Stage 8: the daily job and the fingerprint lookup
 * (supabase/migrations/20261213050319_admin_v2_daily_job.sql, docs/admin-v2-plan.md L1,
 * G6, L7). Runs on PGlite locally and in "check", and on the Supabase image in the
 * "database" job, before and after the contract.
 */

const ENGINE = process.env.DB_TEST_URL ? "Supabase image" : "PGlite";

const id = () => crypto.randomUUID();
const OWNER = id();
const STAFF = id();
const session = new Map([OWNER, STAFF].map((u) => [u, id()]));
const as = (sub: string, aal: "aal1" | "aal2"): Identity => ({
  role: "authenticated",
  sub,
  session: session.get(sub)!,
  aal,
});

/** A stand-in token, made for this run (the real one is Vercel's CRON_SECRET). */
const TOKEN = randomBytes(32).toString("base64url");
const OTHER_TOKEN = randomBytes(32).toString("base64url");
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const TODAY = "(now() at time zone 'America/Chicago')::date";
/** A Monday and the Tuesday after it, far from today. */
const MONDAY = "2030-01-07";
const TUESDAY = "2030-01-08";

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => {
  db = await openDb();
}, 60_000);
afterAll(async () => {
  await db?.close();
});

async function seed(tx: Tx, { token = true } = {}) {
  await tx.as({ role: "postgres" });
  await tx.q(
    `insert into auth.users (id, email) select u, e from unnest($1::uuid[], $2::text[]) as t(u, e)`,
    [
      [OWNER, STAFF],
      ["owner@example.test", "staff@example.test"],
    ],
  );
  await tx.q(
    `insert into auth.sessions (id, user_id, created_at) select s, u, now() from unnest($1::uuid[], $2::uuid[]) as t(s, u)`,
    [[...session.values()], [...session.keys()]],
  );
  await tx.q(
    `insert into public.staff (user_id, full_name, role) values ($1, 'Owner One', 'owner'), ($2, 'Staff One', 'staff')`,
    [OWNER, STAFF],
  );
  for (const user of [OWNER, STAFF]) {
    await tx.q(
      `insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
       values ($1, $2, $3, 'totp', 'verified', now(), now())`,
      [id(), user, `phone-${user.slice(0, 8)}`],
    );
  }
  // Each test starts from no codes, no salt, no token, no sent day (the Supabase image
  // may hold rows of other runs: each test rolls back).
  for (const t of [
    "private.visitors_today",
    "private.visit_salt",
    "private.job_token",
    "private.chain_email_sent",
  ]) {
    await tx.q(`delete from ${t}`);
  }
  if (token)
    await tx.q(
      "insert into private.job_token (token_hash) values (decode($1, 'hex'))",
      [sha256(TOKEN)],
    );
  // Codes and salts of today, yesterday and the day before.
  for (const back of [0, 1, 2]) {
    await tx.q(
      `insert into private.visit_salt (day, salt) values (${TODAY} - $1::int, decode($2, 'hex'))`,
      [back, randomBytes(32).toString("hex")],
    );
    for (let i = 0; i < 3; i++) {
      await tx.q(
        `insert into private.visitors_today (day, hash) values (${TODAY} - $1::int, decode($2, 'hex'))`,
        [back, randomBytes(32).toString("hex")],
      );
    }
  }
}

/** What the job must never touch: the log, the notes, the chains, the counts. */
async function untouched(tx: Tx) {
  await tx.as({ role: "postgres" });
  const [row] = await tx.q(
    `select (select count(*)::int from public.audit_log) as log,
            (select count(*)::int from public.lead_notes) as notes,
            (select count(*)::int from public.leads) as leads,
            (select jsonb_agg(jsonb_build_object('log', c.log, 'seq', c.seq, 'head', encode(c.head, 'hex')) order by c.log)
               from private.log_chain c) as chains,
            (select count(*)::int from public.visits_daily) as visits`,
  );
  return row;
}
async function codes(tx: Tx) {
  await tx.as({ role: "postgres" });
  return tx.q<{ day: string; codes: number; salts: number }>(
    `select d.day::text as day,
            (select count(*)::int from private.visitors_today v where v.day = d.day) as codes,
            (select count(*)::int from private.visit_salt s where s.day = d.day) as salts
     from (select day from private.visitors_today union select day from private.visit_salt) d order by d.day`,
  );
}
type Head = { seq: number; head: string };
type Answer = {
  day: string;
  deleted: { codes: number; salts: number };
  email: { audit: Head; notes: Head } | null;
};
async function runJob(tx: Tx, token: string | null = TOKEN) {
  await tx.as({ role: "anon" });
  const [{ a }] = await tx.q<{ a: Answer }>(
    "select public.run_daily_job($1) as a",
    [token],
  );
  return a;
}
async function heads(tx: Tx) {
  await tx.as({ role: "postgres" });
  const rows = await tx.q<{ log: string; seq: string; head: string }>(
    "select log, seq::text as seq, encode(head, 'hex') as head from private.log_chain order by log",
  );
  const of = (log: string) => {
    const r = rows.find((x) => x.log === log)!;
    return { seq: Number(r.seq), head: r.head };
  };
  return { audit: of("audit_log"), notes: of("lead_notes") };
}
async function isMondayToday(tx: Tx) {
  await tx.as({ role: "postgres" });
  const [{ monday }] = await tx.q<{ monday: boolean }>(
    `select extract(isodow from ${TODAY}) = 1 as monday`,
  );
  return monday;
}

describe(`the daily job refuses without its token (L7, ${ENGINE})`, () => {
  it("no token, a wrong one, a short one: refused (42501), nothing deleted", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const before = await codes(tx);
      await tx.as({ role: "anon" });
      for (const t of [OTHER_TOKEN, "", TOKEN.slice(0, 31), `${TOKEN}x`]) {
        expect(await tx.code("select public.run_daily_job($1)", [t]), t).toBe(
          "42501",
        );
        expect(
          await tx.code(`select public.daily_job_email_sent($1, ${TODAY})`, [
            t,
          ]),
          t,
        ).toBe("42501");
      }
      expect(await tx.code("select public.run_daily_job(null)")).toBe("42501");
      expect(await codes(tx)).toEqual(before);
    });
  });

  it("refuses every call until the owner stores the token's hash", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { token: false });
      await tx.as({ role: "anon" });
      expect(await tx.code("select public.run_daily_job($1)", [TOKEN])).toBe(
        "42501",
      );
    });
  });

  it("is refused for every other role, even with the right token", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const before = await codes(tx);
      for (const who of [
        as(OWNER, "aal2"),
        as(STAFF, "aal2"),
        { role: "service_role" } as Identity,
      ]) {
        await tx.as(who);
        expect(await tx.code("select public.run_daily_job($1)", [TOKEN])).toBe(
          "42501",
        );
        expect(
          await tx.code(`select public.daily_job_email_sent($1, ${TODAY})`, [
            TOKEN,
          ]),
        ).toBe("42501");
        expect(await tx.code(`select private.daily_job_for(${TODAY})`)).toBe(
          "42501",
        );
        expect(await tx.code("select private.chain_heads()")).toBe("42501");
      }
      expect(await codes(tx)).toEqual(before);
    });
  });

  it("the database keeps only the token's SHA-256; a changed token replaces it at once", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      const [row] = await tx.q<{ hex: string }>(
        "select encode(token_hash, 'hex') as hex from private.job_token",
      );
      expect(row.hex).toBe(sha256(TOKEN));
      const NEW = randomBytes(32).toString("base64url");
      await tx.q(
        `insert into private.job_token (token_hash) values (decode($1, 'hex'))
         on conflict (id) do update set token_hash = excluded.token_hash, set_at = now()`,
        [sha256(NEW)],
      );
      await tx.as({ role: "anon" });
      expect(await tx.code("select public.run_daily_job($1)", [TOKEN])).toBe(
        "42501",
      );
      expect(await tx.code("select public.run_daily_job($1)", [NEW])).toBe(
        "ok",
      );
    });
  });
});

describe(`every day: the visitor codes and salts of earlier days go (G6, ${ENGINE})`, () => {
  it("deletes the codes and salts of every day before today (Central time) and keeps today's", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const before = await untouched(tx);
      const first = await runJob(tx);
      await tx.as({ role: "postgres" });
      const [{ today }] = await tx.q<{ today: string }>(
        `select ${TODAY}::text as today`,
      );
      expect(first.day).toBe(today);
      expect(first.deleted).toEqual({ codes: 6, salts: 2 });
      expect(await codes(tx)).toEqual([{ day: today, codes: 3, salts: 1 }]);
      // The counts stay; the log, the notes and the chains are not touched.
      expect(await untouched(tx)).toEqual(before);
    });
  });

  it("run twice on one day: the second run deletes nothing more and asks for no second email", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const before = await untouched(tx);
      const monday = await isMondayToday(tx);
      const first = await runJob(tx);
      expect(first.email !== null).toBe(monday);
      if (first.email) {
        // The app marks the day once Resend accepted the email.
        await tx.as({ role: "anon" });
        expect(
          await tx.q("select public.daily_job_email_sent($1, $2::date) as ok", [
            TOKEN,
            first.day,
          ]),
        ).toEqual([{ ok: true }]);
      }
      const second = await runJob(tx);
      expect(second).toEqual({
        ...first,
        deleted: { codes: 0, salts: 0 },
        email: null,
      });
      expect(await untouched(tx)).toEqual(before);
    });
  });
});

describe(`on Monday: the two chains' newest fingerprints, once (L1, ${ENGINE})`, () => {
  it("a Monday gives the newest entry number and fingerprint of the log and of the notes; other days give none", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const want = await heads(tx);
      expect(want.audit.head).toMatch(/^[0-9a-f]{64}$/);
      const [{ a }] = await tx.q<{ a: Answer }>(
        "select private.daily_job_for($1::date) as a",
        [MONDAY],
      );
      expect(a.day).toBe(MONDAY);
      expect(a.email).toEqual(want);
      const [{ b }] = await tx.q<{ b: Answer }>(
        "select private.daily_job_for($1::date) as b",
        [TUESDAY],
      );
      expect(b.email).toBeNull();
      // Fingerprints and numbers only: nothing else leaves the database.
      expect(Object.keys(a).sort()).toEqual(["day", "deleted", "email"]);
      expect(Object.keys(a.email!.audit).sort()).toEqual(["head", "seq"]);
    });
  });

  it("once the day is marked, that Monday asks for no email; only today can be marked, and marking twice changes nothing", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.q(
        "insert into private.chain_email_sent (day) values ($1::date)",
        [MONDAY],
      );
      const [{ a }] = await tx.q<{ a: Answer }>(
        "select private.daily_job_for($1::date) as a",
        [MONDAY],
      );
      expect(a.email).toBeNull();
      await tx.as({ role: "anon" });
      expect(
        await tx.code("select public.daily_job_email_sent($1, $2::date)", [
          TOKEN,
          MONDAY,
        ]),
      ).toBe("22023");
      expect(
        await tx.code(`select public.daily_job_email_sent($1, ${TODAY} - 1)`, [
          TOKEN,
        ]),
      ).toBe("22023");
      expect(
        await tx.code("select public.daily_job_email_sent($1, null)", [TOKEN]),
      ).toBe("22023");
      for (let i = 0; i < 2; i++) {
        expect(
          await tx.q(`select public.daily_job_email_sent($1, ${TODAY}) as ok`, [
            TOKEN,
          ]),
        ).toEqual([{ ok: true }]);
      }
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          `select count(*)::int as n from private.chain_email_sent where day = ${TODAY}`,
        ),
      ).toEqual([{ n: 1 }]);
      expect((await runJob(tx)).email).toBeNull();
    });
  });

  it("the job's role cannot log in or bypass RLS, and has rights on its four tables only", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          "select rolcanlogin, rolbypassrls, rolsuper from pg_roles where rolname = 'daily_job'",
        ),
      ).toEqual([{ rolcanlogin: false, rolbypassrls: false, rolsuper: false }]);
      const rights = await tx.q<{ t: string }>(
        `select n.nspname || '.' || c.relname as t
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname in ('public', 'private') and c.relkind in ('r', 'p', 'v')
           and has_table_privilege('daily_job', c.oid, 'select,insert,update,delete,truncate,references,trigger')
         order by 1`,
      );
      expect(rights.map((r) => r.t)).toEqual([
        "private.chain_email_sent",
        "private.job_token",
        "private.visit_salt",
        "private.visitors_today",
      ]);
      const fns = await tx.q<{ fn: string; owner: string; secdef: boolean }>(
        `select n.nspname || '.' || p.proname as fn, pg_get_userbyid(p.proowner) as owner, p.prosecdef as secdef
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where pg_get_userbyid(p.proowner) = 'daily_job' order by 1`,
      );
      expect(fns).toEqual([
        { fn: "private.daily_job_for", owner: "daily_job", secdef: true },
        // After v2 (P1): the Monday lead numbers' gate and its public entry.
        {
          fn: "private.daily_job_numbers_for",
          owner: "daily_job",
          secdef: true,
        },
        { fn: "private.job_token_ok", owner: "daily_job", secdef: false },
        { fn: "public.daily_job_email_sent", owner: "daily_job", secdef: true },
        {
          fn: "public.daily_job_lead_numbers",
          owner: "daily_job",
          secdef: true,
        },
        // After v2 (P4): the retention rule's public entry (the run itself is postgres-owned).
        { fn: "public.daily_job_retention", owner: "daily_job", secdef: true },
        { fn: "public.run_daily_job", owner: "daily_job", secdef: true },
      ]);
      expect(
        await tx.q(
          "select has_schema_privilege('daily_job', 'public', 'create') as c, has_schema_privilege('daily_job', 'private', 'create') as p",
        ),
      ).toEqual([{ c: false, p: false }]);
      // The two chains' heads are the only thing of the log it can read.
      expect(
        await tx.q(
          `select has_function_privilege('daily_job', 'private.chain_heads()', 'execute') as heads,
                  has_function_privilege('daily_job', 'private.chain_entry(text, bigint)', 'execute') as entry,
                  has_function_privilege('daily_job', 'private.audit_chain_status()', 'execute') as status`,
        ),
      ).toEqual([{ heads: true, entry: false, status: false }]);
    });
  });
});

describe(`"Compare a fingerprint": admin_chain_entry (owner only, logged; L1, ${ENGINE})`, () => {
  it("gives the stored fingerprint of an entry and of a note, also of a deleted lead's note; nothing for a number not in the chain", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const LEAD = id();
      await tx.q(
        "insert into public.leads (id, form, first_name, email) values ($1, 'contact', 'Ann', 'ann@example.test')",
        [LEAD],
      );
      await tx.q(
        "insert into public.lead_notes (lead_id, kind, body, author_id) values ($1, 'note', 'Called.', $2)",
        [LEAD, OWNER],
      );
      const [note] = await tx.q<{ seq: string; hash: string }>(
        "select chain_seq::text as seq, encode(hash, 'hex') as hash from public.lead_notes where lead_id = $1",
        [LEAD],
      );
      const [entry] = await tx.q<{ seq: string; hash: string }>(
        "select chain_seq::text as seq, encode(hash, 'hex') as hash from public.audit_log order by chain_seq desc limit 1",
      );
      const ask = async (e: number | null, n: number | null) => {
        await tx.as(as(OWNER, "aal2"));
        const [{ r }] = await tx.q<{
          r: { entry: Head | null; note: Head | null };
        }>("select public.admin_chain_entry($1, $2) as r", [e, n]);
        return r;
      };
      expect(await ask(Number(entry.seq), Number(note.seq))).toEqual({
        entry: { seq: Number(entry.seq), head: entry.hash },
        note: { seq: Number(note.seq), head: note.hash },
      });
      // The lead is deleted: its note keeps its place in the chain, and its fingerprint.
      await tx.as({ role: "postgres" });
      await tx.q("delete from public.leads where id = $1", [LEAD]);
      expect(await ask(null, Number(note.seq))).toEqual({
        entry: null,
        note: { seq: Number(note.seq), head: note.hash },
      });
      expect(await ask(Number(entry.seq) + 1_000_000, null)).toEqual({
        entry: { seq: Number(entry.seq) + 1_000_000, head: null },
        note: null,
      });
    });
  });

  it("each lookup is logged as a view of the log, with the numbers asked for", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const [{ last }] = await tx.q<{ last: string }>(
        "select coalesce(max(id), 0)::text as last from public.audit_log",
      );
      await tx.as(as(OWNER, "aal2"));
      await tx.q("select public.admin_chain_entry(3, null)");
      await tx.q("select public.admin_chain_entry(4, 2)");
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          "select user_id, action, lead_id, detail from public.audit_log where id > $1 order by id",
          [last],
        ),
      ).toEqual([
        {
          user_id: OWNER,
          action: "view_audit",
          lead_id: null,
          detail: { fingerprint: { entry: 3 } },
        },
        {
          user_id: OWNER,
          action: "view_audit",
          lead_id: null,
          detail: { fingerprint: { entry: 4, note: 2 } },
        },
      ]);
    });
  });

  it("refused, with nothing logged: staff, an owner without the second factor, signed out; and a number below 1 or none", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const [{ last }] = await tx.q<{ last: string }>(
        "select coalesce(max(id), 0)::text as last from public.audit_log",
      );
      for (const who of [
        as(STAFF, "aal2"),
        as(OWNER, "aal1"),
        { role: "anon" } as Identity,
      ]) {
        await tx.as(who);
        expect(await tx.code("select public.admin_chain_entry(1, 1)")).toBe(
          "42501",
        );
      }
      await tx.as(as(OWNER, "aal2"));
      for (const sql of [
        "select public.admin_chain_entry()",
        "select public.admin_chain_entry(null, null)",
        "select public.admin_chain_entry(0, null)",
        "select public.admin_chain_entry(null, -1)",
      ]) {
        expect(await tx.code(sql), sql).toBe("22023");
      }
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          "select count(*)::int as n from public.audit_log where id > $1",
          [last],
        ),
      ).toEqual([{ n: 0 }]);
    });
  });
});

/*
 * After v2, item 1: the lead numbers of the Monday email
 * (supabase/migrations/20261213230218_after_v2_weekly_numbers.sql, docs/admin-v2-plan.md P1).
 */
type Numbers = {
  week: { from: string; to: string };
  received: number;
  still_new: number;
  new_late: number;
  overdue: number;
  unassigned: number;
};
/** The Monday of this week (Central), so last week is in the past and every cutoff is real. */
const THIS_MONDAY = `(${TODAY} - (extract(isodow from ${TODAY})::int - 1))`;
const CUTOFF = "now() - interval '1 hour'";

/** Leads of last week, of the week before, and older: each counted where the Dashboard counts it. */
async function seedLeads(tx: Tx) {
  await tx.as({ role: "postgres" });
  await tx.q("delete from public.leads");
  const L = `(${THIS_MONDAY} - 7)::timestamp at time zone 'America/Chicago'`;
  await tx.q(
    `insert into public.leads (created_at, form, first_name, email, phone, company, message, status, outcome, assigned_to, follow_up_on)
     values
       -- last week: 5 received (spam not counted), 2 of them still New
       (${L} + interval '1 minute',  'contact', 'Avery', 'a@example.test', null, 'Acme LLC', 'Hello', 'new',       null,     null, null),
       (${L} + interval '3 days',    'home',    'Blake', 'b@example.test', null, null,       null,    'new',       null,     $1,   null),
       (${L} + interval '4 days',    'contact', 'Casey', 'c@example.test', null, null,       null,    'contacted', null,     $1,   ${THIS_MONDAY} - 1),
       (${L} + interval '5 days',    'contact', 'Devon', 'd@example.test', null, null,       null,    'booked',    null,     null, ${THIS_MONDAY}),
       (${L} + interval '6 days 23 hours 59 minutes', 'callback', 'Ellis', null, '214-555-0100', null, null,    'closed',    'client', $1,   ${THIS_MONDAY} - 3),
       (${L} + interval '2 days',    'contact', 'Spam',  's@example.test', null, null,       null,    'spam',      null,     null, ${THIS_MONDAY} - 5),
       -- the week before (not "received last week"), still New and late, overdue, nobody
       (${L} - interval '1 minute',  'contact', 'Frank', 'f@example.test', null, null,       null,    'new',       null,     null, ${THIS_MONDAY} - 2),
       -- this week (from Monday 00:00 Central): not last week; New but received after the cutoff
       (greatest(now() - interval '10 minutes', ${THIS_MONDAY}::timestamp at time zone 'America/Chicago'), 'home',  'Gale',  'g@example.test', null, null,       null,    'new',       null,     null, null)`,
    [OWNER],
  );
}
async function numbersFor(tx: Tx, day: string, cutoff = CUTOFF) {
  await tx.as({ role: "postgres" });
  const [{ n }] = await tx.q<{ n: Numbers | null }>(
    `select private.daily_job_numbers_for(${day}, ${cutoff}) as n`,
  );
  return n;
}

describe(`on Monday: the lead numbers, counts only (P1, ${ENGINE})`, () => {
  it("last week's leads and today's three lists, with the Dashboard's definitions", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await seedLeads(tx);
      const before = await untouched(tx);
      const n = await numbersFor(tx, THIS_MONDAY);
      await tx.as({ role: "postgres" });
      const [{ from, to }] = await tx.q<{ from: string; to: string }>(
        `select (${THIS_MONDAY} - 7)::text as from, (${THIS_MONDAY} - 1)::text as to`,
      );
      expect(n).toEqual({
        week: { from, to },
        // Avery, Blake, Casey, Devon, Ellis (Sunday 23:59 Central); not the spam, not Frank, not Gale.
        received: 5,
        // Avery and Blake.
        still_new: 2,
        // New and received before the cutoff: Avery, Blake, Frank (not Gale, 10 minutes old).
        new_late: 3,
        // A follow-up date before that Monday, not closed or spam: Casey, Frank (not Ellis, not the spam, not Devon's that day).
        overdue: 2,
        // Nobody, not closed or spam: Avery, Devon, Frank, Gale.
        unassigned: 4,
      });
      // Numbers and two dates only: no name, address, company or message leaves the database.
      expect(JSON.stringify(n)).not.toMatch(/Avery|Blake|Acme|Hello|@/);
      // It counts; it writes nothing (no log row, no note, no chain change).
      expect(await untouched(tx)).toEqual(before);
    });
  });

  it("nothing on other days, nothing once the Monday's email went out", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await seedLeads(tx);
      for (const back of [1, 2, 3, 4, 5, 6])
        expect(
          await numbersFor(tx, `${THIS_MONDAY} + ${back}`),
          String(back),
        ).toBeNull();
      expect(await numbersFor(tx, THIS_MONDAY)).not.toBeNull();
      await tx.q(
        `insert into private.chain_email_sent (day) values (${THIS_MONDAY})`,
      );
      expect(await numbersFor(tx, THIS_MONDAY)).toBeNull();
    });
  });

  it("the New cutoff must be a real instant of the last 61 days (22023 otherwise)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      for (const bad of [
        "null",
        "now() + interval '1 hour'",
        "now() - interval '70 days'",
      ]) {
        expect(
          await tx.code(
            `select private.daily_job_numbers_for(${THIS_MONDAY}, ${bad})`,
          ),
          bad,
        ).toBe("22023");
      }
      expect(
        await tx.code(`select private.daily_job_numbers_for(null, ${CUTOFF})`),
      ).toBe("22023");
    });
  });

  it("only with the job's token, through the API role; today is the database's own date", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await seedLeads(tx);
      const want = await numbersFor(tx, TODAY);
      await tx.as({ role: "anon" });
      for (const t of [OTHER_TOKEN, "", TOKEN.slice(0, 31), `${TOKEN}x`]) {
        expect(
          await tx.code(`select public.daily_job_lead_numbers($1, ${CUTOFF})`, [
            t,
          ]),
          t,
        ).toBe("42501");
      }
      expect(
        await tx.code(`select public.daily_job_lead_numbers(null, ${CUTOFF})`),
      ).toBe("42501");
      const [{ n }] = await tx.q<{ n: Numbers | null }>(
        `select public.daily_job_lead_numbers($1, ${CUTOFF}) as n`,
        [TOKEN],
      );
      expect(n).toEqual(want);
      expect(
        await tx.code(
          "select public.daily_job_lead_numbers($1, now() + interval '1 hour')",
          [TOKEN],
        ),
      ).toBe("22023");
      for (const who of [
        as(OWNER, "aal2"),
        as(STAFF, "aal2"),
        { role: "service_role" } as Identity,
      ]) {
        await tx.as(who);
        expect(
          await tx.code(`select public.daily_job_lead_numbers($1, ${CUTOFF})`, [
            TOKEN,
          ]),
        ).toBe("42501");
        expect(
          await tx.code(
            `select private.daily_job_numbers_for(${TODAY}, ${CUTOFF})`,
          ),
        ).toBe("42501");
        expect(
          await tx.code(
            `select private.weekly_lead_numbers(${TODAY}, ${CUTOFF})`,
          ),
        ).toBe("42501");
      }
      await tx.as({ role: "anon" });
      expect(
        await tx.code(
          `select private.weekly_lead_numbers(${TODAY}, ${CUTOFF})`,
        ),
      ).toBe("42501");
    });
  });

  it("the job's role still has no right on leads: it may only run the function that counts", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          `select has_table_privilege('daily_job', 'public.leads', 'select,insert,update,delete') as leads,
                  has_table_privilege('daily_job', 'public.lead_notes', 'select,insert,update,delete') as notes,
                  has_function_privilege('daily_job', 'private.weekly_lead_numbers(date, timestamptz)', 'execute') as counts,
                  pg_get_userbyid((select proowner from pg_proc where oid = 'private.weekly_lead_numbers(date, timestamptz)'::regprocedure)) as owner`,
        ),
      ).toEqual([
        { leads: false, notes: false, counts: true, owner: "postgres" },
      ]);
    });
  });
});
