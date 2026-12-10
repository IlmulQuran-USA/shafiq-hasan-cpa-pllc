import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inTx, openDbAsSuperuser, type Tx } from "./harness";

vi.mock("server-only", () => ({}));

/*
 * The Auth triggers of Stage 2 (docs/admin-v2-plan.md C2), fired the way Supabase Auth
 * fires them: as its own database role, `supabase_auth_admin`. That role owns the auth
 * tables and has usage on the auth schema, and nothing in public or private. So the
 * triggers must write the log with their own rights (security definer), never the
 * caller's. Runs on PGlite (tests/db/supabase-shim.sql sets the role up as Supabase does)
 * and on the Supabase image in the "database" job (the real role). There `postgres` may
 * not take Auth's role, so this file connects as the local stack's superuser and sets
 * each role in turn (harness.ts openDbAsSuperuser); the rows are still written as postgres.
 */

const AUTH_ROLE = "supabase_auth_admin";
const ENGINE = process.env.DB_TEST_URL ? "Supabase image" : "PGlite";

const OWNER = crypto.randomUUID();
const STAFF = crypto.randomUUID();
const OUTSIDER = crypto.randomUUID();

let db: Awaited<ReturnType<typeof openDbAsSuperuser>>;
beforeAll(async () => {
  db = await openDbAsSuperuser();
}, 60_000);
afterAll(async () => {
  await db?.close();
});

let logBefore = 0;

async function seed(tx: Tx) {
  await tx.as({ role: "postgres" });
  await tx.q(
    `insert into auth.users (id, email) values ($1, 'owner@example.test'), ($2, 'staff@example.test'), ($3, 'outsider@example.test')`,
    [OWNER, STAFF, OUTSIDER],
  );
  await tx.q(
    `insert into public.staff (user_id, full_name, role) values ($1, 'Owner One', 'owner'), ($2, 'Staff Two', 'staff')`,
    [OWNER, STAFF],
  );
  const [{ last }] = await tx.q<{ last: string | number }>("select coalesce(max(id), 0) as last from public.audit_log");
  logBefore = Number(last);
}

/** Supabase Auth's own connection: its role, and no signed-in person (no JWT claims). */
async function asAuth(tx: Tx) {
  await tx.as({ role: "postgres" });
  await tx.q(`set local role ${AUTH_ROLE}`);
}

type LogRow = { user_id: string | null; action: string; detail: Record<string, unknown> };
async function newRows(tx: Tx) {
  await tx.as({ role: "postgres" });
  return tx.q<LogRow>("select user_id, action, detail from public.audit_log where id > $1 order by id", [logBefore]);
}

async function triggersPresent(tx: Tx) {
  await tx.as({ role: "postgres" });
  const rows = await tx.q(
    `select tgname from pg_trigger where tgname in ('audit_mfa_change', 'audit_password_change') and not tgisinternal`,
  );
  return rows.length === 2;
}

describe(`Supabase Auth's own role fires the Auth triggers (C2, ${ENGINE})`, () => {
  it("the role owns the auth tables, uses the auth schema, and has nothing in public or private", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const owners = await tx.q<{ t: string; owner: string }>(
        `select c.relname as t, pg_get_userbyid(c.relowner) as owner from pg_class c
         where c.oid in ('auth.users'::regclass, 'auth.mfa_factors'::regclass, 'auth.sessions'::regclass) order by 1`,
      );
      expect(owners).toEqual([
        { t: "mfa_factors", owner: AUTH_ROLE },
        { t: "sessions", owner: AUTH_ROLE },
        { t: "users", owner: AUTH_ROLE },
      ]);
      const [rights] = await tx.q<Record<string, boolean>>(
        `select has_schema_privilege($1, 'auth', 'USAGE') as auth_usage,
                has_schema_privilege($1, 'private', 'USAGE') as private_usage,
                has_schema_privilege($1, 'public', 'CREATE') as public_create`,
        [AUTH_ROLE],
      );
      expect(rights).toEqual({ auth_usage: true, private_usage: false, public_create: false });
      const tables = await tx.q<{ t: string }>(
        `select format('%I.%I', n.nspname, c.relname) as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname in ('public', 'private') and c.relkind in ('r', 'p', 'v', 'm')
           and (has_table_privilege($1, c.oid, 'SELECT') or has_table_privilege($1, c.oid, 'INSERT')
                or has_table_privilege($1, c.oid, 'UPDATE') or has_table_privilege($1, c.oid, 'DELETE'))`,
        [AUTH_ROLE],
      );
      expect(tables).toEqual([]);
      const functions = await tx.q<{ f: string }>(
        `select p.oid::regprocedure::text as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('public', 'private') and has_function_privilege($1, p.oid, 'EXECUTE')`,
        [AUTH_ROLE],
      );
      expect(functions).toEqual([]);
    });
  });

  it("authenticator added, verified and removed; password changed: logged for the firm's people only", async (ctx) => {
    await inTx(db, async (tx) => {
      if (!(await triggersPresent(tx))) {
        console.log(`[C2] auth triggers on ${ENGINE}: refused, fallback applies`);
        ctx.skip();
        return;
      }
      await seed(tx);
      const mine = crypto.randomUUID();
      const theirs = crypto.randomUUID();
      await asAuth(tx);
      // Auth writes as its role and cannot read the log it causes.
      expect(await tx.code("select 1 from public.audit_log limit 1")).toBe("42501");
      expect(await tx.code("insert into public.audit_log (action) values ('view_list')")).toBe("42501");

      // Added (not yet verified): not an authenticator yet, so nothing is logged.
      await tx.q(
        `insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
         values ($1, $2, 'phone', 'totp', 'unverified', now(), now()), ($3, $4, 'phone', 'totp', 'unverified', now(), now())`,
        [mine, STAFF, theirs, OUTSIDER],
      );
      expect(await newRows(tx)).toEqual([]);

      await asAuth(tx);
      await tx.q("update auth.mfa_factors set status = 'verified', updated_at = now() where id in ($1, $2)", [
        mine,
        theirs,
      ]);
      await tx.q("delete from auth.mfa_factors where id in ($1, $2)", [mine, theirs]);
      // Any change of the stored hash counts; the value is a placeholder, not a password.
      await tx.q("update auth.users set encrypted_password = md5(random()::text) where id in ($1, $2)", [
        STAFF,
        OUTSIDER,
      ]);
      expect((await newRows(tx)).map((r) => [r.user_id, r.action, r.detail])).toEqual([
        [STAFF, "mfa_enrolled", { factor_id: mine, type: "totp" }],
        [STAFF, "mfa_removed", { factor_id: mine, type: "totp" }],
        [STAFF, "password_changed", {}],
      ]);

      // The rows joined the chain like any other.
      const [{ c }] = await tx.q<{ c: { intact: boolean } }>("select private.audit_chain_status() as c");
      expect(c.intact).toBe(true);
    });
  });

  it("an account deleted: an outsider's goes with its authenticator and nothing is logged; a person of the firm's is refused", async (ctx) => {
    await inTx(db, async (tx) => {
      if (!(await triggersPresent(tx))) {
        ctx.skip();
        return;
      }
      await seed(tx);
      const factor = crypto.randomUUID();
      await asAuth(tx);
      await tx.q(
        `insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
         values ($1, $2, 'phone', 'totp', 'verified', now(), now())`,
        [factor, OUTSIDER],
      );
      expect(await tx.code("delete from auth.users where id = $1", [OUTSIDER])).toBe("ok");
      expect(await newRows(tx)).toEqual([]);

      // A person of the firm keeps their name in the record for good (people, C0): Auth
      // cannot delete the account (the owner removes a person instead: Stage 5's ban).
      await asAuth(tx);
      // Refused by a foreign key to auth.users: people.user_id "on delete restrict" (23001),
      // or the log's user_id (23503) when that check runs first. Postgres runs the checks
      // in the order of their internal ids, which differs between PGlite and the image.
      // Either way the account stays, the person stays and nothing is logged (below).
      expect(["23001", "23503"]).toContain(await tx.code("delete from auth.users where id = $1", [STAFF]));
      await tx.as({ role: "postgres" });
      expect(await tx.q("select 1 from auth.users where id = $1", [STAFF])).toHaveLength(1);
      await tx.as({ role: "postgres" });
      const left = await tx.q("select 1 from public.people where user_id = $1", [STAFF]);
      expect(left).toHaveLength(1);
      expect(await newRows(tx)).toEqual([]);
    });
  });
});
