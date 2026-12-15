import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inTx, openDb, type Identity, type Tx } from "./harness";

vi.mock("server-only", () => ({}));

/*
 * After v2, item 3: the assignment email's notice
 * (supabase/migrations/20261214003214_after_v2_assignment_email.sql, docs/admin-v2-plan.md P3).
 * Runs on PGlite locally and in "check", and on the Supabase image in the "database" job.
 */

const ENGINE = process.env.DB_TEST_URL ? "Supabase image" : "PGlite";
const id = () => crypto.randomUUID();
const OWNER = id();
const STAFF = id();
const MATE = id();
const session = new Map([OWNER, STAFF, MATE].map((u) => [u, id()]));
const as = (sub: string, aal: "aal1" | "aal2" = "aal2"): Identity => ({
  role: "authenticated",
  sub,
  session: session.get(sub)!,
  aal,
});
const [A, B, C, D] = [0, 1, 2, 3].map(() => id());

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => {
  db = await openDb();
}, 60_000);
afterAll(async () => {
  await db?.close();
});

let logBefore = 0;
async function seed(tx: Tx) {
  await tx.as({ role: "postgres" });
  await tx.q("delete from public.leads");
  await tx.q("delete from private.assign_email_sent");
  await tx.q(
    `insert into auth.users (id, email) values ($1, 'owner@example.test'), ($2, 'staff@example.test'), ($3, ' mate@example.test ')`,
    [OWNER, STAFF, MATE],
  );
  await tx.q(
    `insert into auth.sessions (id, user_id, created_at) select s, u, now() from unnest($1::uuid[], $2::uuid[]) as t(s, u)`,
    [[...session.values()], [...session.keys()]],
  );
  await tx.q(
    `insert into public.staff (user_id, full_name, role) values ($1, 'Owner One', 'owner'), ($2, 'Staff Two', 'staff'), ($3, 'Mate Three', 'staff')`,
    [OWNER, STAFF, MATE],
  );
  for (const user of [OWNER, STAFF, MATE]) {
    await tx.q(
      `insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
       values ($1, $2, 'phone', 'totp', 'verified', now(), now())`,
      [id(), user],
    );
  }
  await tx.q(
    `insert into public.leads (id, form, first_name, last_name, email, phone, status) values
       ($1, 'contact', 'Avery', 'Stone', 'avery@example.test', '214-555-0101', 'new'),
       ($2, 'home', 'Blake', null, 'blake@example.test', null, 'new'),
       ($3, 'callback', 'Casey', null, null, '214-555-0103', 'contacted'),
       ($4, 'contact', 'Devon', null, 'devon@example.test', null, 'booked')`,
    [A, B, C, D],
  );
  const [{ last }] = await tx.q<{ last: string | number }>("select coalesce(max(id), 0) as last from public.audit_log");
  logBefore = Number(last);
}

type Notice = { email: string; by: string; count: number; lead: string | null } | null;
type Answer = { n: number; notice: Notice };
async function assign(tx: Tx, who: Identity, ids: string[], person: string | null) {
  await tx.as(who);
  const [{ a }] = await tx.q<{ a: Answer }>("select public.admin_assign_notify($1::uuid[], $2::uuid) as a", [
    ids,
    person,
  ]);
  return a;
}
async function bulk(tx: Tx, who: Identity, ids: string[], args: string) {
  await tx.as(who);
  const [{ a }] = await tx.q<{ a: Answer }>(`select public.admin_bulk_notify($1::uuid[], ${args}) as a`, [ids]);
  return a;
}
async function assignees(tx: Tx) {
  await tx.as({ role: "postgres" });
  return Object.fromEntries(
    (await tx.q<{ id: string; a: string | null }>("select id, assigned_to as a from public.leads")).map((r) => [
      r.id,
      r.a,
    ]),
  );
}
async function lastSent(tx: Tx, person: string, minutesAgo: number) {
  await tx.as({ role: "postgres" });
  await tx.q(`update private.assign_email_sent set sent_at = now() - make_interval(mins => $2) where person = $1`, [
    person,
    minutesAgo,
  ]);
}

describe(`the assignment email's notice (P3, ${ENGINE})`, () => {
  it("one lead given to another member: their sign-in address, the giver's name, one lead; logged as before", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      expect(await assign(tx, as(STAFF), [A], MATE)).toEqual({
        n: 1,
        notice: { email: "mate@example.test", by: "Staff Two", count: 1, lead: A },
      });
      expect((await assignees(tx))[A]).toBe(MATE);
      await tx.as({ role: "postgres" });
      expect(
        await tx.q("select user_id, action, lead_id, detail from public.audit_log where id > $1 order by id", [
          logBefore,
        ]),
      ).toEqual([{ user_id: STAFF, action: "assigned", lead_id: A, detail: { from: null, to: MATE } }]);
    });
  });

  it("nothing for I'll take it, for nobody, for leads already theirs, or for a status-only change", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      expect(await assign(tx, as(STAFF), [A], STAFF)).toEqual({ n: 1, notice: null });
      expect(await assign(tx, as(STAFF), [A], null)).toEqual({ n: 1, notice: null });
      expect(await bulk(tx, as(STAFF), [A, B], "p_person => null, p_unassign => true")).toEqual({ n: 2, notice: null });
      expect(await bulk(tx, as(STAFF), [A, B], "p_status => 'booked'")).toEqual({ n: 2, notice: null });
      // Already Mate's: no change, so no notice (and nothing counted against the 10 minutes).
      await tx.as({ role: "postgres" });
      await tx.q("update public.leads set assigned_to = $1 where id = $2", [MATE, C]);
      expect(await assign(tx, as(STAFF), [C], MATE)).toEqual({ n: 1, notice: null });
      await tx.as({ role: "postgres" });
      expect(await tx.q("select count(*)::int as n from private.assign_email_sent")).toEqual([{ n: 0 }]);
      expect((await assign(tx, as(STAFF), [A], MATE)).notice).not.toBeNull();
    });
  });

  it("several leads at once: one notice, with how many changed, and a lead only when it is one", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q("update public.leads set assigned_to = $1 where id = $2", [MATE, C]);
      expect(await bulk(tx, as(OWNER), [A, B, C], `p_status => 'contacted', p_person => '${MATE}'`)).toEqual({
        n: 3,
        notice: { email: "mate@example.test", by: "Owner One", count: 2, lead: null },
      });
      expect(await assignees(tx)).toMatchObject({ [A]: MATE, [B]: MATE, [C]: MATE });
      // Two of three already Staff's: one lead changes, so that one is named.
      await tx.as({ role: "postgres" });
      await tx.q("update public.leads set assigned_to = $1 where id = any($2::uuid[])", [STAFF, [A, B]]);
      expect(await bulk(tx, as(OWNER), [A, B, D], `p_person => '${STAFF}'`)).toEqual({
        n: 3,
        notice: { email: "staff@example.test", by: "Owner One", count: 1, lead: D },
      });
    });
  });

  it("at most one notice per person in 10 minutes, decided by the database; others are not held back", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      expect((await assign(tx, as(STAFF), [A], MATE)).notice).not.toBeNull();
      // The assignment still happens; only the notice is held back.
      expect(await assign(tx, as(OWNER), [B], MATE)).toEqual({ n: 1, notice: null });
      expect((await assignees(tx))[B]).toBe(MATE);
      expect((await bulk(tx, as(OWNER), [C, D], `p_person => '${MATE}'`)).notice).toBeNull();
      // Another person gets theirs.
      expect((await assign(tx, as(OWNER), [A], STAFF)).notice).toMatchObject({ email: "staff@example.test" });
      // At 9 minutes still none; from 10 minutes on, one again.
      await lastSent(tx, MATE, 9);
      expect((await assign(tx, as(OWNER), [A], MATE)).notice).toBeNull();
      await lastSent(tx, MATE, 10);
      expect((await assign(tx, as(OWNER), [B], STAFF)).notice).toBeNull();
      expect((await assign(tx, as(OWNER), [B], MATE)).notice).toMatchObject({ email: "mate@example.test", count: 1 });
    });
  });

  it("the old functions' refusals are kept: not a member (22023), a lead gone (P0002), not allowed (42501)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(as(STAFF));
      expect(await tx.code("select public.admin_assign_notify($1::uuid[], $2::uuid)", [[A], id()])).toBe("22023");
      expect(await tx.code("select public.admin_assign_notify($1::uuid[], $2::uuid)", [[A, id()], MATE])).toBe("P0002");
      expect(
        await tx.code("select public.admin_bulk_notify($1::uuid[], p_person => $2::uuid)", [[A, id()], MATE]),
      ).toBe("P0002");
      expect(await tx.code("select public.admin_bulk_notify($1::uuid[])", [[A]])).toBe("22023");
      for (const who of [as(STAFF, "aal1"), { role: "anon" }, { role: "service_role" }] as Identity[]) {
        await tx.as(who);
        const w = JSON.stringify(who);
        expect(await tx.code("select public.admin_assign_notify($1::uuid[], $2::uuid)", [[A], MATE]), w).toBe("42501");
        expect(await tx.code("select public.admin_bulk_notify($1::uuid[], p_person => $2::uuid)", [[A], MATE]), w).toBe(
          "42501",
        );
      }
      await tx.as({ role: "postgres" });
      expect(await tx.q("select count(*)::int as n from private.assign_email_sent")).toEqual([{ n: 0 }]);
      expect(Object.values(await assignees(tx)).every((a) => a === null)).toBe(true);
    });
  });

  it("owners and rights: lead_admin owns the two; the helper and the table are closed to every API role", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          `select n.nspname || '.' || p.proname as fn, pg_get_userbyid(p.proowner) as owner, p.prosecdef as secdef
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where p.proname in ('admin_assign_notify', 'admin_bulk_notify', 'assign_notice') order by 1`,
        ),
      ).toEqual([
        { fn: "private.assign_notice", owner: "postgres", secdef: true },
        { fn: "public.admin_assign_notify", owner: "lead_admin", secdef: true },
        { fn: "public.admin_bulk_notify", owner: "lead_admin", secdef: true },
      ]);
      for (const role of ["anon", "authenticated", "service_role"]) {
        expect(
          await tx.q(
            `select has_function_privilege($1, 'private.assign_notice(uuid, integer, uuid)', 'execute') as notice,
                    has_table_privilege($1, 'private.assign_email_sent', 'select,insert,update,delete') as sent`,
            [role],
          ),
          role,
        ).toEqual([{ notice: false, sent: false }]);
      }
      expect(
        await tx.q(
          `select has_function_privilege('lead_admin', 'private.assign_notice(uuid, integer, uuid)', 'execute') as lead_admin,
                  has_function_privilege('firm_admin', 'private.assign_notice(uuid, integer, uuid)', 'execute') as firm_admin,
                  has_function_privilege('daily_job', 'private.assign_notice(uuid, integer, uuid)', 'execute') as daily_job,
                  has_table_privilege('lead_admin', 'auth.users', 'select') as reads_auth,
                  has_schema_privilege('lead_admin', 'public', 'create') as create_public`,
        ),
      ).toEqual([{ lead_admin: true, firm_admin: false, daily_job: false, reads_auth: false, create_public: false }]);
    });
  });
});
