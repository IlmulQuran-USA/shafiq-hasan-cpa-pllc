import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PUBLIC_ROUTES } from "../e2e/routes";
import { inTx, openDb, type Identity, type Tx } from "./harness";

vi.mock("server-only", () => ({}));

/*
 * Admin v2, Stage 6: visitors (supabase/migrations/20261211164739_admin_v2_visits.sql,
 * docs/admin-v2-plan.md C11, C12 "Visits", F, G3, G4, L7, L8). Runs on PGlite locally and
 * in "check", and on the Supabase image in the "database" job.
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

/** A stand-in token, made for this run (the real one is the server's VISIT_TOKEN). */
const TOKEN = randomBytes(32).toString("base64url");
const OTHER_TOKEN = randomBytes(32).toString("base64url");
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
/** What the server sends for a person: a 64-character hex value (src/lib/visits/). */
const visitor = () => randomBytes(32).toString("hex");

const MIGRATION = fs.readFileSync(
  path.join(process.cwd(), "supabase/migrations/20261211164739_admin_v2_visits.sql"),
  "utf8",
);
const SOURCES = [
  "direct",
  "google",
  "bing",
  "duckduckgo",
  "yahoo",
  "facebook",
  "instagram",
  "linkedin",
  "x",
  "youtube",
  "email",
  "other-site",
];

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => {
  db = await openDb();
}, 60_000);
afterAll(async () => {
  await db?.close();
});

let logBefore = 0;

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
  // Tests start from an empty counter (the Supabase image may hold rows of other runs: each test rolls back).
  await tx.q("delete from public.visits_daily");
  await tx.q("delete from public.visit_days");
  await tx.q("delete from private.visitors_today");
  await tx.q("delete from private.visit_salt");
  await tx.q("delete from private.visit_token");
  if (token) {
    await tx.q("insert into private.visit_token (token_hash) values (decode($1, 'hex'))", [sha256(TOKEN)]);
  }
  const [{ last }] = await tx.q<{ last: string | number }>("select coalesce(max(id), 0) as last from public.audit_log");
  logBefore = Number(last);
}

/** record_visit as the /v route calls it: the API role anon (the publishable key). */
async function record(
  tx: Tx,
  path: string,
  source = "google",
  entry = true,
  person: string | null = null,
  token = TOKEN,
) {
  await tx.as({ role: "anon" });
  return tx.code("select public.record_visit($1, $2, $3, $4, $5)", [token, path, source, entry, person]);
}

type Count = { day: string; path: string; source: string; views: number; entries: number };
async function counts(tx: Tx) {
  await tx.as({ role: "postgres" });
  return tx.q<Count>(
    `select day::text, path, source, views::int, entries::int from public.visits_daily order by path, source`,
  );
}
async function people(tx: Tx) {
  await tx.as({ role: "postgres" });
  const [row] = await tx.q<{ people: number | null; hashes: number; salts: number }>(
    `select (select people::int from public.visit_days where day = (now() at time zone 'America/Chicago')::date) as people,
            (select count(*)::int from private.visitors_today) as hashes,
            (select count(*)::int from private.visit_salt) as salts`,
  );
  return row;
}

describe(`G2, L7: record_visit refuses without the server's token (${ENGINE})`, () => {
  it("refuses a call with no token, a wrong token or a short one, and writes nothing", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      expect(await record(tx, "/", "google", true, null, OTHER_TOKEN)).toBe("42501");
      expect(await record(tx, "/", "google", true, null, "")).toBe("42501");
      expect(await record(tx, "/", "google", true, null, TOKEN.slice(0, 20))).toBe("42501");
      await tx.as({ role: "anon" });
      expect(await tx.code("select public.record_visit(null, '/', 'google', true, null)")).toBe("42501");
      expect(await counts(tx)).toEqual([]);
    });
  });

  it("refuses every call until the owner stores the token's hash", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { token: false });
      expect(await record(tx, "/")).toBe("42501");
      expect(await counts(tx)).toEqual([]);
    });
  });

  it("is refused for every other role, even with the right token", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      for (const who of [as(OWNER, "aal2"), as(STAFF, "aal2"), { role: "service_role" } as Identity]) {
        await tx.as(who);
        expect(await tx.code("select public.record_visit($1, '/', 'google', true, null)", [TOKEN])).toBe("42501");
      }
      expect(await counts(tx)).toEqual([]);
    });
  });

  it("the database keeps only the token's SHA-256, never the token", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      const [row] = await tx.q<{ hex: string }>("select encode(token_hash, 'hex') as hex from private.visit_token");
      expect(row.hex).toBe(sha256(TOKEN));
      expect(row.hex).not.toContain(Buffer.from(TOKEN).toString("hex"));
      // A changed token: one update of the hash. The old token is refused at once.
      const NEW = randomBytes(32).toString("base64url");
      await tx.q("update private.visit_token set token_hash = decode($1, 'hex'), set_at = now()", [sha256(NEW)]);
      expect(await record(tx, "/", "google", true, null, TOKEN)).toBe("42501");
      expect(await record(tx, "/", "google", true, null, NEW)).toBe("ok");
    });
  });
});

describe(`G3: what is stored, and nothing more (${ENGINE})`, () => {
  it("adds 1 view per call, and 1 entry only for the first page of a visit", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      expect(await record(tx, "/services/tax", "google", true)).toBe("ok");
      expect(await record(tx, "/services/tax", "google", false)).toBe("ok");
      expect(await record(tx, "/contact", "google", false)).toBe("ok");
      const rows = await counts(tx);
      expect(rows.map(({ path, source, views, entries }) => ({ path, source, views, entries }))).toEqual([
        { path: "/contact", source: "google", views: 1, entries: 0 },
        { path: "/services/tax", source: "google", views: 2, entries: 1 },
      ]);
      const [{ today }] = await tx.q<{ today: string }>(
        "select ((now() at time zone 'America/Chicago')::date)::text as today",
      );
      expect(new Set(rows.map((r) => r.day))).toEqual(new Set([today]));
    });
  });

  it("stores an unknown page or source as 'other'", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      expect(await record(tx, "/admin/leads", "google")).toBe("ok");
      expect(await record(tx, "/wp-login.php", "evil.example")).toBe("ok");
      expect(await record(tx, "/about", "https://www.google.com/search?q=cpa")).toBe("ok");
      expect((await counts(tx)).map(({ path, source }) => `${path} ${source}`)).toEqual([
        "/about other",
        "other google",
        "other other",
      ]);
    });
  });

  it("no column can hold an IP address, a browser string, a time of day or an identifier", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      const cols = await tx.q<{ table_name: string; column_name: string; data_type: string }>(
        `select table_name, column_name, data_type from information_schema.columns
         where table_schema = 'public' and table_name in ('visits_daily', 'visit_days') order by 1, ordinal_position`,
      );
      expect(cols).toEqual([
        { table_name: "visit_days", column_name: "day", data_type: "date" },
        { table_name: "visit_days", column_name: "people", data_type: "bigint" },
        { table_name: "visits_daily", column_name: "day", data_type: "date" },
        { table_name: "visits_daily", column_name: "path", data_type: "text" },
        { table_name: "visits_daily", column_name: "source", data_type: "text" },
        { table_name: "visits_daily", column_name: "views", data_type: "bigint" },
        { table_name: "visits_daily", column_name: "entries", data_type: "bigint" },
      ]);
      // The two text columns take only the known values: even postgres cannot put anything else there.
      expect(
        await tx.code(
          "insert into public.visits_daily (day, path, source) values (current_date, '203.0.113.7', 'google')",
        ),
      ).toBe("23514");
      expect(
        await tx.code(
          "insert into public.visits_daily (day, path, source) values (current_date, '/', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)')",
        ),
      ).toBe("23514");
      // The private tables hold a hash or a salt of 32 bytes, and a date: never text.
      const priv = await tx.q<{ table_name: string; column_name: string; data_type: string }>(
        `select table_name, column_name, data_type from information_schema.columns
         where table_schema = 'private' and table_name in ('visitors_today', 'visit_salt') order by 1, ordinal_position`,
      );
      expect(priv).toEqual([
        { table_name: "visit_salt", column_name: "day", data_type: "date" },
        { table_name: "visit_salt", column_name: "salt", data_type: "bytea" },
        { table_name: "visitors_today", column_name: "day", data_type: "date" },
        { table_name: "visitors_today", column_name: "hash", data_type: "bytea" },
      ]);
    });
  });

  it("the page list in the migration is the site's public routes (tests/e2e/routes.ts)", () => {
    const routes = PUBLIC_ROUTES.filter((r) => r.status === 200)
      .map((r) => r.path)
      .sort();
    const listed = [
      ...MIGRATION.match(/create or replace function private\.visit_paths\(\)[\s\S]*?\]::text\[\]/)![0].matchAll(
        /'(\/[^']*)'/g,
      ),
    ]
      .map((m) => m[1])
      .sort();
    expect(listed).toEqual(routes);
    const sources = [
      ...MIGRATION.match(/create or replace function private\.visit_sources\(\)[\s\S]*?\]::text\[\]/)![0].matchAll(
        /'([a-z-]+)'/g,
      ),
    ].map((m) => m[1]);
    expect(sources).toEqual(SOURCES);
  });
});

describe(`L8: people per day, kept for the current day only (${ENGINE})`, () => {
  it("counts a person once a day, salted, and never keeps the value the server sent", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const a = visitor();
      const b = visitor();
      for (const v of [a, a, b, a]) expect(await record(tx, "/", "direct", true, v)).toBe("ok");
      expect(await record(tx, "/", "direct", true, "not-a-hex-value")).toBe("ok");
      expect(await record(tx, "/", "direct", true, null)).toBe("ok");
      expect(await people(tx)).toEqual({ people: 2, hashes: 2, salts: 1 });
      const hashes = await tx.q<{ hex: string }>("select encode(hash, 'hex') as hex from private.visitors_today");
      for (const { hex } of hashes) {
        expect([a, b]).not.toContain(hex);
        expect([sha256(a), sha256(b)]).not.toContain(hex);
      }
    });
  });

  it("the next day, the first call deletes the day before's hashes and salt; only the count stays", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      // The state at the end of yesterday (Central time): 3 people, their hashes and the day's salt.
      await tx.q(
        `insert into public.visit_days (day, people) values ((now() at time zone 'America/Chicago')::date - 1, 3)`,
      );
      await tx.q(
        `insert into private.visit_salt (day, salt) values ((now() at time zone 'America/Chicago')::date - 1, decode($1, 'hex'))`,
        [visitor()],
      );
      for (const v of [visitor(), visitor(), visitor()]) {
        await tx.q(
          `insert into private.visitors_today (day, hash) values ((now() at time zone 'America/Chicago')::date - 1, decode($1, 'hex'))`,
          [v],
        );
      }
      expect(await record(tx, "/about", "bing", true, visitor())).toBe("ok");
      await tx.as({ role: "postgres" });
      const left = await tx.q<{ t: string; n: number }>(
        `select 'hashes before today' as t, count(*)::int as n from private.visitors_today where day < (now() at time zone 'America/Chicago')::date
         union all select 'salts before today', count(*)::int from private.visit_salt where day < (now() at time zone 'America/Chicago')::date
         union all select 'yesterday''s people', people::int from public.visit_days where day = (now() at time zone 'America/Chicago')::date - 1`,
      );
      expect(left).toEqual([
        { t: "hashes before today", n: 0 },
        { t: "salts before today", n: 0 },
        { t: "yesterday's people", n: 3 },
      ]);
      expect(await people(tx)).toEqual({ people: 1, hashes: 1, salts: 1 });
    });
  });

  it("today's salt is random and new each day: the same person gives a different hash", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const a = visitor();
      expect(await record(tx, "/", "direct", true, a)).toBe("ok");
      await tx.as({ role: "postgres" });
      const [first] = await tx.q<{ hex: string; salt: string }>(
        "select encode(h.hash, 'hex') as hex, encode(s.salt, 'hex') as salt from private.visitors_today h join private.visit_salt s using (day)",
      );
      // A new day: move today's rows back one day; the next call starts the new day.
      await tx.q("update private.visitors_today set day = day - 1");
      await tx.q("update private.visit_salt set day = day - 1");
      expect(await record(tx, "/", "direct", true, a)).toBe("ok");
      await tx.as({ role: "postgres" });
      const [second] = await tx.q<{ hex: string; salt: string }>(
        "select encode(h.hash, 'hex') as hex, encode(s.salt, 'hex') as salt from private.visitors_today h join private.visit_salt s using (day)",
      );
      expect(second.salt).not.toBe(first.salt);
      expect(second.hex).not.toBe(first.hex);
    });
  });
});

describe(`G4: a leaked token or a flood can only add counts, within the limits (${ENGINE})`, () => {
  it("whatever is sent, a day holds at most 16 pages x 13 sources rows", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const paths = ["/", "/about", "/contact", "/services/tax", "/x", "/admin", "/../../etc/passwd", "a".repeat(5000)];
      const sources = [...SOURCES, "evil", "", "google.com"];
      let calls = 0;
      for (const p of paths) {
        for (const s of sources) {
          expect(await record(tx, p, s, calls % 2 === 0)).toBe("ok");
          calls++;
        }
      }
      for (let i = 0; i < 40; i++)
        expect(await record(tx, `/flood-${i}-${randomBytes(8).toString("hex")}`, `s${i}`)).toBe("ok");
      const rows = await counts(tx);
      expect(rows.length).toBeLessThanOrEqual(16 * 13);
      // 4 known pages and "other", each with the 12 sources and "other".
      expect(rows.length).toBe(5 * 13);
      expect(rows.reduce((n, r) => n + r.views, 0)).toBe(calls + 40);
      for (const r of rows) {
        expect(["/", "/about", "/contact", "/services/tax", "other"]).toContain(r.path);
        expect([...SOURCES, "other"]).toContain(r.source);
      }
    });
  });

  it("the people of a day stop at 20,000: no hash is kept beyond the limit", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q(
        `insert into public.visit_days (day, people) values ((now() at time zone 'America/Chicago')::date, 19998)`,
      );
      for (let i = 0; i < 5; i++) expect(await record(tx, "/", "direct", true, visitor())).toBe("ok");
      expect(await people(tx)).toEqual({ people: 20000, hashes: 2, salts: 1 });
      // The page views are still counted.
      expect((await counts(tx))[0].views).toBe(5);
    });
  });

  it("the writer's role cannot log in or bypass RLS, and has no right on leads, the log, the team or the settings", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(
        await tx.q("select rolcanlogin, rolbypassrls, rolsuper from pg_roles where rolname = 'visit_counter'"),
      ).toEqual([{ rolcanlogin: false, rolbypassrls: false, rolsuper: false }]);
      const rights = await tx.q<{ t: string }>(
        `select n.nspname || '.' || c.relname as t
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname in ('public', 'private') and c.relkind in ('r', 'p', 'v')
           and has_table_privilege('visit_counter', c.oid, 'select,insert,update,delete,truncate,references,trigger')
         order by 1`,
      );
      expect(rights.map((r) => r.t)).toEqual([
        "private.visit_salt",
        "private.visit_token",
        "private.visitors_today",
        "public.visit_days",
        // Admin v3 (A): the counts by country, written beside visits_daily.
        "public.visits_country_daily",
        "public.visits_daily",
      ]);
      const [fn] = await tx.q<{ owner: string; secdef: boolean }>(
        `select pg_get_userbyid(p.proowner) as owner, p.prosecdef as secdef from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'record_visit'`,
      );
      expect(fn).toEqual({ owner: "visit_counter", secdef: true });
    });
  });
});

describe(`F, C11: the Visitors page (admin_visits) (${ENGINE})`, () => {
  type Answer = {
    days: { day: string; views: number; entries: number; people: number }[];
    pages: { path: string; views: number; entries: number }[];
    sources: { source: string; views: number; entries: number }[];
    leads: number;
  };
  async function view(tx: Tx, who: Identity, days = 6) {
    await tx.as(who);
    const [{ a }] = await tx.q<{ a: Answer }>(
      `select public.admin_visits((now() at time zone 'America/Chicago')::date - $1::int, (now() at time zone 'America/Chicago')::date) as a`,
      [days],
    );
    return a;
  }

  it("owner and staff see every day of the range, the pages, the sources, the people and the leads; each view is logged", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await record(tx, "/", "google", true, visitor());
      await record(tx, "/services/tax", "google", false);
      await record(tx, "/", "direct", true, visitor());
      await tx.as({ role: "postgres" });
      await tx.q(
        `insert into public.leads (form, first_name, email, status) values
           ('contact', 'A', 'a@example.test', 'new'), ('home', 'B', 'b@example.test', 'spam')`,
      );
      for (const who of [OWNER, STAFF]) {
        const a = await view(tx, as(who, "aal2"));
        expect(a.days).toHaveLength(7);
        expect(a.days.at(-1)).toMatchObject({ views: 3, entries: 2, people: 2 });
        expect(a.days.slice(0, 6).every((d) => d.views === 0 && d.people === 0)).toBe(true);
        expect(a.pages).toEqual([
          { path: "/", views: 2, entries: 2 },
          { path: "/services/tax", views: 1, entries: 0 },
        ]);
        expect(a.sources).toEqual([
          { source: "google", views: 2, entries: 1 },
          { source: "direct", views: 1, entries: 1 },
        ]);
        expect(a.leads).toBe(1);
      }
      await tx.as({ role: "postgres" });
      const rows = await tx.q<{ user_id: string; action: string }>(
        "select user_id, action from public.audit_log where id > $1 order by id",
        [logBefore],
      );
      expect(rows).toEqual([
        { user_id: OWNER, action: "view_visitors" },
        { user_id: STAFF, action: "view_visitors" },
      ]);
    });
  });

  it("is refused, with nothing logged, signed out, at aal1, outside the firm, and with a range over 400 days", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      for (const who of [
        { role: "anon" } as Identity,
        as(STAFF, "aal1"),
        as(OWNER, "aal1"),
        { role: "service_role" } as Identity,
      ]) {
        await tx.as(who);
        expect(await tx.code("select public.admin_visits(current_date - 6, current_date)")).toBe("42501");
      }
      await tx.as(as(OWNER, "aal2"));
      expect(await tx.code("select public.admin_visits(current_date - 401, current_date)")).toBe("22023");
      expect(await tx.code("select public.admin_visits(current_date, current_date - 1)")).toBe("22023");
      expect(await tx.code("select public.admin_visits(null, current_date)")).toBe("22023");
      await tx.as({ role: "postgres" });
      expect(await tx.q("select 1 from public.audit_log where id > $1", [logBefore])).toEqual([]);
    });
  });

  it("a removed member is refused at once", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q("delete from public.staff where user_id = $1", [STAFF]);
      await tx.as(as(STAFF, "aal2"));
      expect(await tx.code("select public.admin_visits(current_date - 6, current_date)")).toBe("42501");
    });
  });
});
