import fs from "node:fs";
import path from "node:path";

/*
 * Database test harness (docs/05-DATABASE.md "Testing the access rules").
 *
 * - Locally and in the CI job "check": PGlite (Postgres 17 in-process) with
 *   tests/db/supabase-shim.sql, then every file in supabase/migrations in order.
 * - In the CI job "database": the real Supabase Postgres image started by
 *   `supabase start`, which has already applied the migrations the way
 *   `supabase db push` does. DB_TEST_URL points at it. This is a test-only switch:
 *   the app never reads it, and it never names the remote project.
 *
 * Every test runs in a transaction that is rolled back, so tests never see each
 * other's rows. Inside, `as()` switches to an API role with a simulated JWT, the
 * way PostgREST does (`set local role` + `request.jwt.claims`).
 */

export type Identity =
  | { role: "postgres" }
  | { role: "anon" }
  | { role: "service_role" }
  | { role: "authenticated"; sub: string; session: string; aal: "aal1" | "aal2" };

type Row = Record<string, unknown>;

export interface Tx {
  q<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Runs a statement that must fail; returns its SQLSTATE code (or "ok" if it did not fail). */
  code(sql: string, params?: unknown[]): Promise<string>;
  as(who: Identity): Promise<void>;
}

interface Backend {
  name: "pglite" | "supabase";
  query(sql: string, params?: unknown[]): Promise<Row[]>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

const MIGRATIONS = path.join(process.cwd(), "supabase", "migrations");

async function pglite(): Promise<Backend> {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  await db.exec(fs.readFileSync(path.join(process.cwd(), "tests/db/supabase-shim.sql"), "utf8"));
  for (const file of fs
    .readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(fs.readFileSync(path.join(MIGRATIONS, file), "utf8"));
  }
  return {
    name: "pglite",
    query: async (sql, params) => (await db.query<Row>(sql, params)).rows,
    exec: async (sql) => void (await db.exec(sql)),
    close: () => db.close(),
  };
}

async function supabase(url: string): Promise<Backend> {
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return {
    name: "supabase",
    query: async (sql, params) => (await client.query(sql, params as unknown[])).rows as Row[],
    exec: async (sql) => void (await client.query(sql)),
    close: () => client.end(),
  };
}

export async function openDb(): Promise<Backend> {
  const url = process.env.DB_TEST_URL;
  return url ? supabase(url) : pglite();
}

/**
 * Rows like the live database has, put in between migrations (tests/db/live-rows/).
 * `<migration file>.sql` there holds the rows the live database has just before that
 * migration is pushed, written for the schema of the migrations before it.
 */
export const LIVE_ROWS = path.join(process.cwd(), "tests", "db", "live-rows");

/**
 * The migrations in steps, the way the live database gets them: every migration in
 * order, and before each one that has a file in tests/db/live-rows/, that file's rows
 * (as postgres). So each migration meets data, as it will when the owner pushes it.
 *
 * - PGlite (locally and in both CI jobs): a new database, built here.
 * - The Supabase image: the "database" job builds it the same way with
 *   `supabase db push` and psql (tests/db/live-rows/apply.mjs) and passes its URL as
 *   DB_STEPS_URL. This is a test-only switch, like DB_TEST_URL.
 */
export async function openDbInSteps(): Promise<Backend & { engine: string }> {
  const url = process.env.DB_STEPS_URL;
  if (url) return { ...(await supabase(url)), engine: "Supabase image, db push in steps" };
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  await db.exec(fs.readFileSync(path.join(process.cwd(), "tests/db/supabase-shim.sql"), "utf8"));
  const rows = new Set(fs.readdirSync(LIVE_ROWS).filter((f) => f.endsWith(".sql")));
  const migrations = fs
    .readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of rows) {
    if (!migrations.includes(file)) throw new Error(`live-rows/${file}: no migration of that name`);
  }
  for (const file of migrations) {
    if (rows.has(file)) await db.exec(fs.readFileSync(path.join(LIVE_ROWS, file), "utf8"));
    await db.exec(fs.readFileSync(path.join(MIGRATIONS, file), "utf8"));
  }
  return {
    name: "pglite",
    engine: "PGlite, in steps",
    query: async (sql, params) => (await db.query<Row>(sql, params)).rows,
    exec: async (sql) => void (await db.exec(sql)),
    close: () => db.close(),
  };
}

let savepoint = 0;

/** Runs `fn` in a transaction that is always rolled back. */
export async function inTx(db: Backend, fn: (tx: Tx) => Promise<void>) {
  await db.exec("begin");
  const tx: Tx = {
    q: async <T extends Row>(sql: string, params?: unknown[]) => (await db.query(sql, params)) as T[],
    code: async (sql, params) => {
      const name = `s${++savepoint}`;
      await db.exec(`savepoint ${name}`);
      try {
        await db.query(sql, params);
        await db.exec(`release savepoint ${name}`);
        return "ok";
      } catch (err) {
        await db.exec(`rollback to savepoint ${name}`);
        return String((err as { code?: string }).code ?? "unknown");
      }
    },
    as: async (who) => {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        who.role === "authenticated"
          ? JSON.stringify({ sub: who.sub, role: who.role, aal: who.aal, session_id: who.session })
          : who.role === "postgres"
            ? ""
            : JSON.stringify({ role: who.role }),
      ]);
      if (who.role !== "postgres") await db.exec(`set local role ${who.role}`);
    },
  };
  try {
    await fn(tx);
  } finally {
    await db.exec("rollback");
  }
}
