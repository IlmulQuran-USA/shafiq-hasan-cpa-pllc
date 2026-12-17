import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inTx, openDb, type Identity, type Tx } from "./harness";

/*
 * Admin v3, pull request A: the visit counter also counts by country
 * (supabase/migrations/20261217064903_visits_by_country.sql, docs/admin-v3-plan.md
 * section 4). Runs on PGlite locally and in "check", and on the Supabase image in the
 * "database" job.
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

const TOKEN = randomBytes(32).toString("base64url");
const OTHER_TOKEN = randomBytes(32).toString("base64url");
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const visitor = () => randomBytes(32).toString("hex");
const IP = "203.0.113.7";

const MIGRATION = fs.readFileSync(
  path.join(process.cwd(), "supabase/migrations/20261217064903_visits_by_country.sql"),
  "utf8",
);

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => {
  db = await openDb();
}, 60_000);
afterAll(async () => {
  await db?.close();
});

async function seed(tx: Tx, { token = true } = {}) {
  await tx.as({ role: "postgres" });
  await tx.q(`insert into auth.users (id, email) select u, e from unnest($1::uuid[], $2::text[]) as t(u, e)`, [
    [OWNER, STAFF],
    ["owner@example.test", "staff@example.test"],
  ]);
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
  // Each test starts from an empty counter (each test rolls back).
  for (const t of [
    "public.visits_country_daily",
    "public.visits_daily",
    "public.visit_days",
    "private.visitors_today",
    "private.visit_salt",
    "private.visit_token",
  ]) {
    await tx.q(`delete from ${t}`);
  }
  if (token) await tx.q("insert into private.visit_token (token_hash) values (decode($1, 'hex'))", [sha256(TOKEN)]);
}

/** record_visit with six parameters, as the new /v route calls it (anon, the publishable key). */
async function visit(tx: Tx, country: string | null, { entry = true, person = null as string | null, token = TOKEN } = {}) {
  await tx.as({ role: "anon" });
  return tx.code(
    `select public.record_visit(p_token => $1, p_path => '/', p_source => 'google', p_entry => $2,
                                p_visitor => $3, p_country => $4)`,
    [token, entry, person, country],
  );
}
async function lead(tx: Tx, country: string | null, token = TOKEN) {
  await tx.as({ role: "anon" });
  return tx.code("select public.record_lead_country(p_token => $1, p_country => $2)", [token, country]);
}

type Row = { country: string; views: number; entries: number; people: number; leads: number };
async function countries(tx: Tx) {
  await tx.as({ role: "postgres" });
  return tx.q<Row>(
    `select country, views::int, entries::int, people::int, leads::int from public.visits_country_daily
     where day = (now() at time zone 'America/Chicago')::date order by country`,
  );
}

describe(`the country list (${ENGINE})`, () => {
  it("holds the 249 ISO 3166-1 codes, in order, each once, and not 'ZZ'", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const [{ list }] = await tx.q<{ list: string[] }>("select private.visit_countries() as list");
      expect(list).toHaveLength(249);
      expect([...list].sort()).toEqual(list);
      expect(new Set(list).size).toBe(249);
      expect(list.every((c) => /^[A-Z]{2}$/.test(c))).toBe(true);
      for (const c of ["US", "CA", "GB", "BD", "PK", "IN", "SA", "AE", "MX"]) expect(list).toContain(c);
      for (const c of ["ZZ", "XK", "UK", "EU"]) expect(list).not.toContain(c);
    });
  });

  it("is closed to the API roles, as private.visit_paths() is", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const [r] = await tx.q(
        `select has_function_privilege('anon', 'private.visit_countries()', 'execute') as anon,
                has_function_privilege('authenticated', 'private.visit_countries()', 'execute') as auth,
                has_function_privilege('service_role', 'private.visit_countries()', 'execute') as service,
                has_function_privilege('visit_counter', 'private.visit_countries()', 'execute') as counter`,
      );
      expect(r).toEqual({ anon: false, auth: false, service: false, counter: true });
    });
  });
});

describe(`record_visit with the country (${ENGINE})`, () => {
  it("exactly one record_visit exists, with six parameters, owned by visit_counter, run by anon only", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const fns = await tx.q<{ sig: string; owner: string; secdef: boolean }>(
        `select p.oid::regprocedure::text as sig, pg_get_userbyid(p.proowner) as owner, p.prosecdef as secdef
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('record_visit', 'record_lead_country') order by 1`,
      );
      expect(fns).toEqual([
        { sig: "record_lead_country(text,text)", owner: "visit_counter", secdef: true },
        { sig: "record_visit(text,text,text,boolean,text,text)", owner: "visit_counter", secdef: true },
      ]);
      for (const fn of ["record_visit(text,text,text,boolean,text,text)", "record_lead_country(text,text)"]) {
        const [r] = await tx.q(
          `select has_function_privilege('anon', $1, 'execute') as anon,
                  has_function_privilege('authenticated', $1, 'execute') as auth,
                  has_function_privilege('service_role', $1, 'execute') as service`,
          [`public.${fn}`],
        );
        expect(r, fn).toEqual({ anon: true, auth: false, service: false });
      }
    });
  });

  it("the call the live site makes today (five named parameters) still works, and counts as Unknown", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "anon" });
      expect(
        await tx.code(
          `select public.record_visit(p_token => $1, p_path => '/', p_source => 'google', p_entry => true, p_visitor => $2)`,
          [TOKEN, visitor()],
        ),
      ).toBe("ok");
      // And by position, as the older tests call it.
      expect(await tx.code("select public.record_visit($1, '/', 'google', false, null)", [TOKEN])).toBe("ok");
      expect(await countries(tx)).toEqual([{ country: "ZZ", views: 2, entries: 1, people: 1, leads: 0 }]);
      await tx.as({ role: "postgres" });
      expect(
        await tx.q("select views::int, entries::int from public.visits_daily where path = '/' and source = 'google'"),
      ).toEqual([{ views: 2, entries: 1 }]);
    });
  });

  it("one view adds one view (and one entry for a first page); a second view by the same visitor that day adds no person", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const me = visitor();
      expect(await visit(tx, "US", { person: me })).toBe("ok");
      expect(await countries(tx)).toEqual([{ country: "US", views: 1, entries: 1, people: 1, leads: 0 }]);
      expect(await visit(tx, "US", { person: me, entry: false })).toBe("ok");
      expect(await countries(tx)).toEqual([{ country: "US", views: 2, entries: 1, people: 1, leads: 0 }]);
      expect(await visit(tx, "US", { person: visitor() })).toBe("ok");
      expect(await visit(tx, "CA", { person: visitor() })).toBe("ok");
      expect(await countries(tx)).toEqual([
        { country: "CA", views: 1, entries: 1, people: 1, leads: 0 },
        { country: "US", views: 3, entries: 2, people: 2, leads: 0 },
      ]);
      // The day's own numbers are unchanged by the country: 4 views, 3 entries, 3 people.
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          `select (select sum(views)::int from public.visits_daily) as views,
                  (select sum(entries)::int from public.visits_daily) as entries,
                  (select people::int from public.visit_days) as people`,
        ),
      ).toEqual([{ views: 4, entries: 3, people: 3 }]);
    });
  });

  it("a missing, lower-case, too long or made-up country is counted as Unknown (ZZ)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      for (const c of [null, "", "us", "USA", "U", "XK", "ZZ", "EU", "1A", IP, "US' or 1=1 --"]) {
        expect(await visit(tx, c), String(c)).toBe("ok");
      }
      expect(await countries(tx)).toEqual([{ country: "ZZ", views: 11, entries: 11, people: 0, leads: 0 }]);
    });
  });

  it("the same visitor in two countries the same day is one person, counted once, in the first", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const me = visitor();
      await visit(tx, "GB", { person: me });
      await visit(tx, "FR", { person: me });
      expect(await countries(tx)).toEqual([
        { country: "FR", views: 1, entries: 1, people: 0, leads: 0 },
        { country: "GB", views: 1, entries: 1, people: 1, leads: 0 },
      ]);
    });
  });

  it("refuses without the token and writes nothing, here or in the day's counts", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      expect(await visit(tx, "US", { token: OTHER_TOKEN })).toBe("42501");
      expect(await visit(tx, "US", { token: "" })).toBe("42501");
      expect(await countries(tx)).toEqual([]);
      // Before the owner stores the token's hash, every call is refused.
      await tx.as({ role: "postgres" });
      await tx.q("delete from private.visit_token");
      expect(await visit(tx, "US")).toBe("42501");
      expect(await lead(tx, "US")).toBe("42501");
      expect(await countries(tx)).toEqual([]);
    });
  });

  it("no column holds an IP address, a browser string, a time, a lead or a visitor value", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await visit(tx, "US", { person: visitor() });
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          `select column_name, data_type from information_schema.columns
           where table_schema = 'public' and table_name = 'visits_country_daily' order by ordinal_position`,
        ),
      ).toEqual([
        { column_name: "day", data_type: "date" },
        { column_name: "country", data_type: "text" },
        { column_name: "views", data_type: "bigint" },
        { column_name: "entries", data_type: "bigint" },
        { column_name: "people", data_type: "bigint" },
        { column_name: "leads", data_type: "bigint" },
      ]);
      // The text column takes only the list or 'ZZ': even postgres cannot put an address there.
      expect(
        await tx.code("insert into public.visits_country_daily (day, country) values (current_date, $1)", [IP]),
      ).toBe("23514");
      expect(
        await tx.code("insert into public.visits_country_daily (day, country, views, entries) values (current_date, 'BD', 1, 2)"),
      ).toBe("23514");
      expect(JSON.stringify(await tx.q("select * from public.visits_country_daily"))).not.toContain(IP);
    });
  });
});

describe(`record_lead_country (${ENGINE})`, () => {
  it("one lead adds one to the country's leads, and nothing else", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      const [before] = await tx.q("select (select count(*)::int from public.leads) as leads, (select count(*)::int from public.audit_log) as log");
      expect(await lead(tx, "US")).toBe("ok");
      expect(await countries(tx)).toEqual([{ country: "US", views: 0, entries: 0, people: 0, leads: 1 }]);
      await visit(tx, "US", { person: visitor() });
      expect(await lead(tx, "US")).toBe("ok");
      expect(await lead(tx, "nowhere")).toBe("ok");
      expect(await countries(tx)).toEqual([
        { country: "US", views: 1, entries: 1, people: 1, leads: 2 },
        { country: "ZZ", views: 0, entries: 0, people: 0, leads: 1 },
      ]);
      // A lead's country is not written anywhere else: not on a lead, not in the log.
      await tx.as({ role: "postgres" });
      expect(
        await tx.q("select (select count(*)::int from public.leads) as leads, (select count(*)::int from public.audit_log) as log"),
      ).toEqual([before]);
    });
  });

  it("refuses without the token, and for every role but anon, and writes nothing", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      expect(await lead(tx, "US", OTHER_TOKEN)).toBe("42501");
      expect(await lead(tx, "US", "")).toBe("42501");
      await tx.as({ role: "anon" });
      expect(await tx.code("select public.record_lead_country(null, 'US')")).toBe("42501");
      for (const who of [as(OWNER, "aal2"), as(STAFF, "aal2"), { role: "service_role" } as Identity]) {
        await tx.as(who);
        expect(await tx.code("select public.record_lead_country($1, 'US')", [TOKEN])).toBe("42501");
      }
      expect(await countries(tx)).toEqual([]);
    });
  });
});

describe(`admin_visits: the "countries" key (${ENGINE})`, () => {
  type Answer = { days: unknown[]; pages: unknown[]; sources: unknown[]; leads: number; countries: Row[] };
  async function view(tx: Tx, who: Identity) {
    await tx.as(who);
    const [{ a }] = await tx.q<{ a: Answer }>(
      `select public.admin_visits((now() at time zone 'America/Chicago')::date - 6, (now() at time zone 'America/Chicago')::date) as a`,
    );
    return a;
  }

  it("lists each country of the range with views, entries, people and leads, largest first; the old keys are unchanged", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      for (let i = 0; i < 3; i++) await visit(tx, "US", { person: visitor() });
      await visit(tx, "BD", { person: visitor() });
      await visit(tx, null);
      await lead(tx, "BD");
      // A row outside the range is left out.
      await tx.as({ role: "postgres" });
      await tx.q(
        `insert into public.visits_country_daily (day, country, views) values ((now() at time zone 'America/Chicago')::date - 30, 'MX', 50)`,
      );
      for (const who of [OWNER, STAFF]) {
        const a = await view(tx, as(who, "aal2"));
        expect(Object.keys(a).sort()).toEqual(["countries", "days", "leads", "pages", "sources"]);
        expect(a.countries).toEqual([
          { country: "US", views: 3, entries: 3, people: 3, leads: 0 },
          { country: "BD", views: 1, entries: 1, people: 1, leads: 1 },
          { country: "ZZ", views: 1, entries: 1, people: 0, leads: 0 },
        ]);
        expect(a.days).toHaveLength(7);
      }
    });
  });

  it("is an empty list when nothing was counted", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      expect((await view(tx, as(OWNER, "aal2"))).countries).toEqual([]);
    });
  });

  it("the counts by country are read only through admin_visits, by staff at aal2", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await visit(tx, "US");
      for (const who of [{ role: "anon" } as Identity, as(OWNER, "aal1"), as(OWNER, "aal2"), { role: "service_role" } as Identity]) {
        await tx.as(who);
        expect(await tx.code("select * from public.visits_country_daily")).toBe("42501");
      }
      await tx.as({ role: "postgres" });
      const [r] = await tx.q(
        `select has_table_privilege('lead_admin', 'public.visits_country_daily', 'SELECT') as reads,
                has_table_privilege('lead_admin', 'public.visits_country_daily', 'INSERT,UPDATE,DELETE,TRUNCATE') as writes,
                has_table_privilege('visit_counter', 'public.visits_country_daily', 'DELETE') as counter_deletes,
                (select relrowsecurity from pg_class where oid = 'public.visits_country_daily'::regclass) as rls`,
      );
      expect(r).toEqual({ reads: true, writes: false, counter_deletes: false, rls: true });
    });
  });
});

describe("the migration file", () => {
  it("runs in the one transaction supabase db push gives each file: no transaction control of its own", () => {
    // Function bodies (between $$) have their own plpgsql begin/end; the statements outside must not.
    const outside = MIGRATION.replace(/\$\$[\s\S]*?\$\$/g, "$$$$").replace(/--.*$/gm, "");
    expect(outside).not.toMatch(/\b(begin|commit|rollback|savepoint|start\s+transaction)\b/i);
  });

  it("drops only the five-parameter record_visit, and nothing else", () => {
    const drops = [...MIGRATION.matchAll(/^\s*drop\s+(?!policy)(\w+)[^;]*;/gim)].map((m) => m[0].trim());
    expect(drops).toEqual(["drop function if exists public.record_visit(text, text, text, boolean, text);"]);
  });
});
