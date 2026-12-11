/**
 * Test-only: the e2e stand-in's database. It runs the REAL migrations in
 * supabase/migrations on PGlite (Postgres in-process), after tests/db/supabase-shim.sql,
 * exactly as tests/db/harness.ts does. The stand-in's /rest/v1/rpc/<name> calls the
 * real function as the API role `authenticated`, with the token's claims in
 * `request.jwt.claims`, the way PostgREST does. So every e2e test also exercises the
 * database rules themselves, not a copy of them in JavaScript (docs/admin-v2-plan.md,
 * Stage 0).
 *
 * One connection; every statement runs through one queue, in order. Never used by the
 * app: it is loaded only by tests/e2e/stubs/supabase-admin.mjs inside the e2e server.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const MIGRATIONS = path.join(ROOT, "supabase", "migrations");
const NAME = /^[a-z_][a-z0-9_]{0,62}$/;

let db = null;
let ready = null;
let chain = Promise.resolve();
const setReturning = new Map(); // function name -> true when it returns a set (PostgREST: an array)

async function open(seed) {
  const { PGlite } = await import("@electric-sql/pglite");
  db = new PGlite();
  await db.exec(fs.readFileSync(path.join(ROOT, "tests/db/supabase-shim.sql"), "utf8"));
  for (const file of fs
    .readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(fs.readFileSync(path.join(MIGRATIONS, file), "utf8"));
  }
  await seed(db);
}

/** Starts the database once (lazily: only a process that serves an admin call pays for it). */
export function start(seed) {
  ready ??= open(seed);
  return ready;
}

/** Runs `fn(db)` after every statement queued before it. */
export function enqueue(seed, fn) {
  const run = chain.then(() => start(seed)).then(() => fn(db));
  chain = run.catch(() => {});
  return run;
}

async function returnsSet(fn) {
  if (!setReturning.has(fn)) {
    const rows = (
      await db.query(
        "select bool_or(p.proretset) as s from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = $1",
        [fn],
      )
    ).rows;
    setReturning.set(fn, rows[0]?.s === true);
  }
  return setReturning.get(fn);
}

/**
 * PostgREST's status for a database error (docs: "HTTP status codes"): a refused right
 * is 401 for anon and 403 for a signed-in caller; a unique or foreign-key conflict is
 * 409; an unknown function 404; other errors raised by a function 400.
 */
function httpStatus(code, anon) {
  if (code === "42501") return anon ? 401 : 403;
  if (code === "23505" || code === "23503") return 409;
  if (code === "42883" || code === "PGRST202") return 404;
  return 400;
}
const NO_FUNCTION = [404, { code: "PGRST202", message: "stub: no such function", details: null, hint: null }];
const errorBody = (err) => ({
  code: String(err?.code ?? "XX000"),
  message: String(err?.message ?? "error"),
  details: null,
  hint: null,
});

/**
 * Calls public.<fn>(args) as `authenticated` with `claims` (or as `anon` when claims is
 * null). `rollback: true` undoes everything afterwards; `before` runs first and `after`
 * last (when the call worked), both as postgres, inside the same transaction. Returns
 * [status, json].
 */
/** A Postgres array literal: every item quoted, so a comma or a brace stays inside it. */
const pgArray = (list) =>
  `{${list.map((x) => (x === null ? "NULL" : `"${String(x).replace(/["\\]/g, "\\$&")}"`)).join(",")}}`;

export function rpc(seed, fn, args, claims, { rollback = false, before = null, after = null } = {}) {
  return enqueue(seed, async (pg) => {
    if (!NAME.test(fn)) return NO_FUNCTION;
    const exists = (
      await pg.query("select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = $1", [fn])
    ).rows.length;
    if (!exists) return NO_FUNCTION;
    const names = Object.keys(args ?? {});
    if (!names.every((n) => NAME.test(n))) return [400, { code: "PGRST100", message: "stub: bad argument name" }];
    // As PostgREST: a JSON list for an array argument (uuid[]) becomes a Postgres array;
    // any other object goes as JSON text.
    const values = names.map((n) => {
      const v = args[n];
      if (Array.isArray(v)) return pgArray(v);
      return v !== null && typeof v === "object" ? JSON.stringify(v) : v;
    });
    const call = `public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(", ")})`;
    const sql = (await returnsSet(fn))
      ? `select coalesce(json_agg(r), '[]'::json) as j from ${call} r`
      : `select to_json(${call}) as j`;
    await pg.exec("begin");
    try {
      if (before) await before(pg);
      await pg.query("select set_config('request.jwt.claims', $1, true)", [
        claims ? JSON.stringify(claims) : JSON.stringify({ role: "anon" }),
      ]);
      await pg.exec(`set local role ${claims ? "authenticated" : "anon"}`);
      const rows = (await pg.query(sql, values)).rows;
      if (after) {
        await pg.exec("reset role");
        await after(pg);
      }
      await pg.exec(rollback ? "rollback" : "commit");
      return [200, rows[0]?.j ?? null];
    } catch (err) {
      await pg.exec("rollback");
      return [httpStatus(err?.code, !claims), errorBody(err)];
    }
  });
}
