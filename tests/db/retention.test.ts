import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inTx, openDb, type Identity, type Tx } from "./harness";

vi.mock("server-only", () => ({}));

/*
 * After v2, item 4: leads deleted after the retention period
 * (supabase/migrations/20261215111104_after_v2_retention.sql, docs/admin-v2-plan.md P4).
 * Runs on PGlite locally and in "check", and on the Supabase image in the "database" job.
 *
 * The run itself is tested on fixed Central dates far from today through
 * private.retention_run_for(day), as the daily job's own tests pass a Monday; the path
 * the app takes (public.daily_job_retention, today's date) is tested with the token.
 */

const ENGINE = process.env.DB_TEST_URL ? "Supabase image" : "PGlite";

const OWNER = crypto.randomUUID();
const STAFF = crypto.randomUUID();
const S_OWNER = crypto.randomUUID();
const S_STAFF = crypto.randomUUID();
const nowS = () => Math.floor(Date.now() / 1000);
const owner = (codeAt?: number): Identity => ({
  role: "authenticated",
  sub: OWNER,
  session: S_OWNER,
  aal: "aal2",
  codeAt,
});
const staff = (codeAt?: number): Identity => ({
  role: "authenticated",
  sub: STAFF,
  session: S_STAFF,
  aal: "aal2",
  codeAt,
});

const TOKEN = randomBytes(32).toString("base64url");
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const TODAY = "(now() at time zone 'America/Chicago')::date";

/** A run day far from today, in winter (no change of clocks near it or a year before). */
const DAY = "2031-01-15";
/** With 12 months: 00:00 Central on 2030-01-15 (06:00 UTC) is the cutoff. */
const EDGE_OUT = crypto.randomUUID(); // 2030-01-14 23:59 Central (2030-01-15 05:59 UTC): deleted
const EDGE_IN = crypto.randomUUID(); // 2030-01-15 00:00 Central: kept, exactly 12 months
const RECENT = crypto.randomUUID(); // 2030-06-01: kept
const OLD = crypto.randomUUID(); // 2029-05-01, with two notes: deleted

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => {
  db = await openDb();
}, 60_000);
afterAll(async () => {
  await db?.close();
});

let logBefore = 0;

async function seed(
  tx: Tx,
  { months = null as number | null, changedOn = null as string | null } = {},
) {
  await tx.as({ role: "postgres" });
  // A clean slate inside this test's transaction (rolled back afterwards).
  for (const t of [
    "public.leads",
    "private.retention_run",
    "private.job_token",
  ])
    await tx.q(`delete from ${t}`);
  await tx.q(
    "insert into private.job_token (token_hash) values (decode($1, 'hex'))",
    [sha256(TOKEN)],
  );
  await tx.q(
    `insert into auth.users (id, email) values ($1, 'owner@example.test'), ($2, 'staff@example.test')`,
    [OWNER, STAFF],
  );
  await tx.q(
    `insert into auth.sessions (id, user_id, created_at) values ($1, $3, now()), ($2, $4, now())`,
    [S_OWNER, S_STAFF, OWNER, STAFF],
  );
  await tx.q(
    `insert into public.staff (user_id, full_name, role) values ($1, 'Owner One', 'owner'), ($2, 'Staff Two', 'staff')`,
    [OWNER, STAFF],
  );
  await tx.q(
    `insert into public.leads (id, created_at, form, first_name, last_name, company, email, phone, message, status) values
       ($1, '2030-01-14 23:59:00-06', 'contact',  'Avery', 'Stone', 'Stone LLC', 'avery@example.test', '214-555-0101', 'Private words.', 'new'),
       ($2, '2030-01-15 00:00:00-06', 'home',     'Blake', null,    null,        'blake@example.test', null,           null,             'closed'),
       ($3, '2030-06-01 12:00:00-05', 'callback', 'Casey', null,    null,        null,                 '214-555-0103', null,             'new'),
       ($4, '2029-05-01 12:00:00-05', 'contact',  'Devon', 'Reyes', null,        'devon@example.test', null,           'Old words.',     'spam')`,
    [EDGE_OUT, EDGE_IN, RECENT, OLD],
  );
  await tx.q(
    `insert into public.lead_notes (lead_id, author_id, kind, body) values ($1, $2, 'note', 'Called twice.'), ($1, $2, 'spoke', null)`,
    [OLD, STAFF],
  );
  await tx.q(
    "update public.firm_settings set retention_months = $1, retention_changed_on = $2",
    [months, changedOn],
  );
  const [{ last }] = await tx.q<{ last: string | number }>(
    "select coalesce(max(id), 0) as last from public.audit_log",
  );
  logBefore = Number(last);
}

type LogRow = {
  user_id: string | null;
  action: string;
  lead_id: string | null;
  detail: Record<string, unknown>;
};
async function newRows(tx: Tx) {
  await tx.as({ role: "postgres" });
  return tx.q<LogRow>(
    "select user_id, action, lead_id, detail from public.audit_log where id > $1 order by id",
    [logBefore],
  );
}
async function leadIds(tx: Tx) {
  await tx.as({ role: "postgres" });
  return (
    await tx.q<{ id: string }>(
      "select id from public.leads order by created_at",
    )
  ).map((r) => r.id);
}
async function runFor(tx: Tx, day: string) {
  await tx.as({ role: "postgres" });
  const [{ r }] = await tx.q<{
    r: { on: boolean; deleted: number; week: number };
  }>("select private.retention_run_for($1::date) as r", [day]);
  return r;
}
/** n leads received on the given Central date at noon, numbered by the minute so the order is known. */
async function oldLeads(tx: Tx, n: number, day = "2029-01-01") {
  await tx.as({ role: "postgres" });
  await tx.q(
    `insert into public.leads (created_at, form, first_name, email)
     select ($2::date + time '12:00' + make_interval(mins => i)) at time zone 'America/Chicago', 'home', 'Old', 'old' || i || '@example.test'
     from generate_series(1, $1::int) i`,
    [n, day],
  );
}

describe(`the retention rule is off by default and then deletes nothing (P4, ${ENGINE})`, () => {
  it("after the migration the rule is off; off, a run deletes nothing, records nothing, logs nothing", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          "select retention_months, retention_changed_on from public.firm_settings",
        ),
      ).toEqual([{ retention_months: null, retention_changed_on: null }]);
      await seed(tx);
      await oldLeads(tx, 30);
      const before = await leadIds(tx);
      expect(await runFor(tx, DAY)).toEqual({
        on: false,
        months: null,
        deleted: 0,
        week: 0,
      });
      expect(await leadIds(tx)).toEqual(before);
      expect(await tx.q("select * from private.retention_run")).toEqual([]);
      expect(await newRows(tx)).toEqual([]);
    });
  });
});

describe(`what a run deletes (P4, ${ENGINE})`, () => {
  it("the boundary day in Central time: 23:59 the day before goes, 00:00 on the day stays, whatever the status", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { months: 12, changedOn: "2031-01-01" });
      expect(await runFor(tx, DAY)).toMatchObject({ on: true, deleted: 2 });
      // EDGE_OUT is 05:59 UTC on Jan 15 (the cutoff's own UTC date), yet Jan 14 in Central time: deleted.
      expect(await leadIds(tx)).toEqual([EDGE_IN, RECENT]);
      // The next day, EDGE_IN is more than 12 months old.
      expect(await runFor(tx, "2031-01-16")).toMatchObject({ deleted: 1 });
      expect(await leadIds(tx)).toEqual([RECENT]);
    });
  });

  it("24 and 36 months move the cutoff back", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { months: 24, changedOn: "2031-01-01" });
      // Cutoff 2029-01-15: no lead is older; on 2031-05-02 the cutoff passes OLD (2029-05-01).
      expect(await runFor(tx, DAY)).toMatchObject({ deleted: 0 });
      expect(await runFor(tx, "2031-05-02")).toMatchObject({ deleted: 1 });
      expect(await leadIds(tx)).not.toContain(OLD);
    });
    await inTx(db, async (tx) => {
      await seed(tx, { months: 36, changedOn: "2031-01-01" });
      expect(await runFor(tx, "2032-05-01")).toMatchObject({ deleted: 0 });
      expect(await runFor(tx, "2032-05-02")).toMatchObject({ deleted: 1 });
    });
  });

  it('the log row is an owner\'s delete row with no person, the reason "retention" and no personal data; both chains stay intact', async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { months: 12, changedOn: "2031-01-01" });
      await runFor(tx, DAY);
      const rows = await newRows(tx);
      expect(rows.map((r) => [r.user_id, r.action, r.lead_id]).sort()).toEqual(
        [
          [null, "deleted", OLD],
          [null, "deleted", EDGE_OUT],
        ].sort(),
      );
      const old = rows.find((r) => r.lead_id === OLD)!;
      expect(old.detail).toEqual({
        form: "contact",
        received_at: expect.stringMatching(/^2029-05-01T17:00:00/),
        reason: "retention",
        notes: 2,
      });
      expect(Object.keys(rows[1].detail).sort()).toEqual([
        "form",
        "notes",
        "reason",
        "received_at",
      ]);
      const text = JSON.stringify(rows);
      for (const personal of [
        "Avery",
        "Stone",
        "avery@",
        "555-0101",
        "Private words",
        "Devon",
        "Reyes",
        "devon@",
        "Old words",
        "Called twice",
      ]) {
        expect(text).not.toContain(personal);
      }
      // The notes went with their lead and left their places in the notes' chain.
      expect(
        await tx.q("select 1 from public.lead_notes where lead_id = $1", [OLD]),
      ).toEqual([]);
      expect(
        await tx.q<{ n: number }>(
          "select count(*)::int as n from private.lead_note_gone where lead_id = $1",
          [OLD],
        ),
      ).toEqual([{ n: 2 }]);
      const [{ log, notes }] = await tx.q<{ log: object; notes: object }>(
        "select private.audit_chain_status() as log, private.notes_chain_status() as notes",
      );
      expect(log).toMatchObject({ intact: true });
      expect(notes).toMatchObject({ intact: true });
    });
  });

  it("at most 200 a day, oldest first; a second run the same day deletes nothing; the rest go the next day", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { months: 12, changedOn: "2031-01-01" });
      await tx.q("delete from public.leads");
      await oldLeads(tx, 250);
      expect(await runFor(tx, DAY)).toEqual({
        on: true,
        months: 12,
        deleted: 200,
        week: 50,
      });
      // The 50 left are the newest 50.
      const [{ n, first }] = await tx.q<{ n: number; first: string }>(
        "select count(*)::int as n, min(email) filter (where created_at = (select min(created_at) from public.leads)) as first from public.leads",
      );
      expect({ n, first }).toEqual({ n: 50, first: "old201@example.test" });
      expect(await runFor(tx, DAY)).toMatchObject({ deleted: 0 });
      expect(await leadIds(tx)).toHaveLength(50);
      expect(await runFor(tx, "2031-01-16")).toMatchObject({
        deleted: 50,
        week: 0,
      });
      expect(
        await tx.q(
          "select day::text, deleted from private.retention_run order by day",
        ),
      ).toEqual([
        { day: DAY, deleted: 200 },
        { day: "2031-01-16", deleted: 50 },
      ]);
    });
  });

  it("the cap holds whatever plan the database picks: 200, never more (CI 2026-12-17)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { months: 12, changedOn: "2031-01-01" });
      await tx.q("delete from public.leads");
      await oldLeads(tx, 250);
      // The plan CI's Postgres sometimes chose: a nested loop that runs the 200 oldest again
      // for each lead. Rows this delete already took are skipped by FOR UPDATE, so the 200
      // slid forward and all 250 went (refused by the run table's check, 23514).
      for (const plan of ["hashjoin", "mergejoin", "hashagg", "material", "sort", "indexscan"]) {
        await tx.q(`set local enable_${plan} = off`);
      }
      // Earlier tests in this file have run the function, and the session keeps the plan of
      // its delete. Without this the settings above change nothing, and the test would pass
      // on the old function too.
      await tx.q("discard plans");
      expect(await runFor(tx, DAY)).toMatchObject({ deleted: 200, week: 50 });
      expect(await leadIds(tx)).toHaveLength(50);
    });
  });

  it("the coming week counts the next seven runs with the cap of 200 a day", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { months: 12, changedOn: "2031-01-01" });
      await tx.q("delete from public.leads");
      await oldLeads(tx, 1700);
      // Today 200; then 7 days of 200 (1400); 100 stay for the week after.
      expect(await runFor(tx, DAY)).toMatchObject({ deleted: 200, week: 1400 });
    });
  });

  it("never on the day it is turned on or changed: the first deletion is on a later Central date", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { months: 12, changedOn: DAY });
      expect(await runFor(tx, DAY)).toMatchObject({
        on: true,
        deleted: 0,
        week: 3,
      });
      expect(await tx.q("select * from private.retention_run")).toEqual([]);
      expect(await leadIds(tx)).toContain(OLD);
      expect(await runFor(tx, "2031-01-16")).toMatchObject({ deleted: 3 });
    });
  });
});

describe(`only the daily job's token runs it (P4, ${ENGINE})`, () => {
  it("a wrong, short or missing token is refused (42501) and nothing is deleted", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { months: 12 });
      await tx.as({ role: "postgres" });
      await tx.q(
        `update public.firm_settings set retention_changed_on = ${TODAY} - 1`,
      );
      await tx.q(
        "update public.leads set created_at = now() - interval '400 days'",
      );
      await tx.as({ role: "anon" });
      for (const token of [
        null,
        "",
        "short",
        randomBytes(32).toString("base64url"),
        `${TOKEN}x`,
      ]) {
        expect(
          await tx.code("select public.daily_job_retention($1)", [token]),
          String(token),
        ).toBe("42501");
      }
      expect(await leadIds(tx)).toHaveLength(4);
    });
  });

  it("with the token, through the API role, today is the database's own Central date", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { months: 12 });
      await tx.as({ role: "postgres" });
      await tx.q(
        `update public.firm_settings set retention_changed_on = ${TODAY} - 1`,
      );
      await tx.q(
        "update public.leads set created_at = now() - interval '400 days'",
      );
      await tx.as({ role: "anon" });
      const [{ r }] = await tx.q<{ r: { deleted: number } }>(
        "select public.daily_job_retention($1) as r",
        [TOKEN],
      );
      // Every seeded lead is now 400 days old.
      expect(r).toMatchObject({ on: true, deleted: 4 });
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          `select (day = ${TODAY}) as today from private.retention_run`,
        ),
      ).toEqual([{ today: true }]);
    });
  });

  it("anon cannot run the private function; staff and owners cannot run the job's function; the job's role has no right on leads or notes", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { months: 12, changedOn: "2031-01-01" });
      await tx.as({ role: "anon" });
      expect(
        await tx.code("select private.retention_run_for($1::date)", [DAY]),
      ).toBe("42501");
      expect(
        await tx.code("select private.retention_preview($1::date)", [DAY]),
      ).toBe("42501");
      for (const who of [owner(nowS()), staff(nowS())]) {
        await tx.as(who);
        expect(
          await tx.code("select public.daily_job_retention($1)", [TOKEN]),
        ).toBe("42501");
        expect(
          await tx.code("select private.retention_run_for($1::date)", [DAY]),
        ).toBe("42501");
      }
      await tx.as({ role: "postgres" });
      const [rights] = await tx.q(
        `select has_table_privilege('daily_job', 'public.leads', 'select') as leads_select,
                has_table_privilege('daily_job', 'public.leads', 'delete') as leads_delete,
                has_table_privilege('daily_job', 'public.lead_notes', 'select') as notes_select,
                has_table_privilege('daily_job', 'private.retention_run', 'select') as run_select,
                has_table_privilege('firm_admin', 'public.leads', 'select') as admin_leads,
                has_function_privilege('daily_job', 'private.retention_run_for(date)', 'execute') as job_runs,
                has_function_privilege('anon', 'public.daily_job_retention(text)', 'execute') as anon_runs,
                has_function_privilege('authenticated', 'public.daily_job_retention(text)', 'execute') as staff_runs,
                has_function_privilege('service_role', 'public.daily_job_retention(text)', 'execute') as service_runs,
                (select pg_get_userbyid(p.proowner) from pg_proc p where p.oid = 'public.daily_job_retention(text)'::regprocedure) as job_owner,
                (select pg_get_userbyid(p.proowner) from pg_proc p where p.oid = 'private.retention_run_for(date)'::regprocedure) as run_owner,
                (select pg_get_userbyid(p.proowner) from pg_proc p where p.oid = 'public.settings_set_retention(integer)'::regprocedure) as set_owner`,
      );
      expect(rights).toEqual({
        leads_select: false,
        leads_delete: false,
        notes_select: false,
        run_select: false,
        admin_leads: false,
        job_runs: true,
        anon_runs: true,
        staff_runs: false,
        service_runs: false,
        job_owner: "daily_job",
        run_owner: "postgres",
        set_owner: "firm_admin",
      });
    });
  });
});

describe(`the owner's setting (P4, ${ENGINE})`, () => {
  it("an owner with a fresh code turns it on, changes it and turns it off; each change logged once with from and to", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(owner(nowS() - 60));
      expect(
        await tx.q("select public.settings_set_retention(12) as m"),
      ).toEqual([{ m: 12 }]);
      expect(
        await tx.q("select public.settings_set_retention(12) as m"),
      ).toEqual([{ m: 12 }]);
      expect(
        await tx.q("select public.settings_set_retention(36) as m"),
      ).toEqual([{ m: 36 }]);
      expect(
        await tx.q("select public.settings_set_retention(null) as m"),
      ).toEqual([{ m: null }]);
      const rows = await newRows(tx);
      expect(rows.map((r) => [r.user_id, r.action, r.detail])).toEqual([
        [OWNER, "retention_changed", { from: null, to: 12 }],
        [OWNER, "retention_changed", { from: 12, to: 36 }],
        [OWNER, "retention_changed", { from: 36, to: null }],
      ]);
      expect(
        await tx.q(
          `select retention_months, (retention_changed_on = ${TODAY}) as today from public.firm_settings`,
        ),
      ).toEqual([{ retention_months: null, today: true }]);
    });
  });

  it("refused: a value other than off, 12, 24 or 36 (22023); an old code (AD001); staff, and an owner without the second factor (42501)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(owner(nowS() - 60));
      for (const m of [0, 6, 13, 48, -12]) {
        expect(
          await tx.code("select public.settings_set_retention($1)", [m]),
          String(m),
        ).toBe("22023");
      }
      await tx.as(owner(nowS() - 6 * 60));
      expect(await tx.code("select public.settings_set_retention(12)")).toBe(
        "AD001",
      );
      await tx.as(staff(nowS()));
      expect(await tx.code("select public.settings_set_retention(12)")).toBe(
        "42501",
      );
      expect(
        await tx.code("update public.firm_settings set retention_months = 12"),
      ).toBe("42501");
      await tx.as({
        role: "authenticated",
        sub: OWNER,
        session: S_OWNER,
        aal: "aal1",
        codeAt: nowS(),
      });
      expect(await tx.code("select public.settings_set_retention(12)")).toBe(
        "42501",
      );
      await tx.as({ role: "anon" });
      expect(await tx.code("select public.settings_set_retention(12)")).toBe(
        "42501",
      );
      expect(await newRows(tx)).toEqual([]);
    });
  });

  it("what owners see: the next run's number (at most 200) and the oldest lead's received date; staff see nothing", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await oldLeads(tx, 230, "2024-01-01");
      await tx.as(owner(nowS() - 60));
      const read = async () =>
        (
          await tx.q<{ r: Record<string, unknown> }>(
            "select public.settings_retention() as r",
          )
        )[0].r;
      expect(await read()).toEqual({
        months: null,
        changed_on: null,
        next_day: null,
        next_run: 0,
        oldest_received: expect.stringMatching(/^2024-01-01T18:01:00/),
      });
      await tx.q("select public.settings_set_retention(12)");
      // Changed today: the next run that may delete is tomorrow's.
      const [{ today, tomorrow }] = await tx.q<{
        today: string;
        tomorrow: string;
      }>(`select ${TODAY}::text as today, (${TODAY} + 1)::text as tomorrow`);
      expect(await read()).toMatchObject({
        months: 12,
        changed_on: today,
        next_day: tomorrow,
        next_run: 200,
      });
      // Changed yesterday and not run today: today's run.
      await tx.as({ role: "postgres" });
      await tx.q(
        `update public.firm_settings set retention_changed_on = ${TODAY} - 1`,
      );
      await tx.as(owner(nowS() - 60));
      expect(await read()).toMatchObject({ next_day: today, next_run: 200 });
      await tx.as(staff(nowS()));
      expect(await tx.code("select public.settings_retention()")).toBe("42501");
    });
  });
});
