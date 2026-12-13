import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { BEFORE_CONTRACT, inTx, openDb, type Identity, type Tx } from "./harness";

/*
 * Stage 8 (the contract) dropped the Phase 5 functions. Their own tests run unchanged on
 * the database before the contract (DB_STAGE=before-contract, harness.ts); where a test
 * used one only to read a lead or change its status, it uses the function that replaced
 * it there, with the same assertions (both write the same log rows).
 */
const LEAD_READ = BEFORE_CONTRACT ? "admin_get_lead" : "admin_lead";
const BOOK = BEFORE_CONTRACT
  ? "select public.admin_update_lead($1, 'booked', null)"
  : "select public.admin_set_status(array[$1]::uuid[], 'booked')";

vi.mock("server-only", () => ({}));

/*
 * Admin v2, Stage 2: roles and the record
 * (supabase/migrations/20261210113453_admin_v2_roles_log.sql, docs/admin-v2-plan.md C3,
 * C5, C9, C12, L1). Runs on PGlite locally and in "check", and on the Supabase image in
 * the "database" job.
 */

const OWNER = crypto.randomUUID();
const STAFF = crypto.randomUUID();
const OUTSIDER = crypto.randomUUID();
const S_OWNER = crypto.randomUUID();
const S_STAFF = crypto.randomUUID();
const S_OUTSIDER = crypto.randomUUID();
const LEAD = crypto.randomUUID();

const ownerMfa: Identity = { role: "authenticated", sub: OWNER, session: S_OWNER, aal: "aal2" };
const ownerNoMfa: Identity = { role: "authenticated", sub: OWNER, session: S_OWNER, aal: "aal1" };
const staffMfa: Identity = { role: "authenticated", sub: STAFF, session: S_STAFF, aal: "aal2" };
const staffNoMfa: Identity = { role: "authenticated", sub: STAFF, session: S_STAFF, aal: "aal1" };
const outsiderMfa: Identity = { role: "authenticated", sub: OUTSIDER, session: S_OUTSIDER, aal: "aal2" };

const ENGINE = process.env.DB_TEST_URL ? "Supabase image" : "PGlite";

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
  await tx.q(
    `insert into auth.users (id, email) values ($1, 'owner@example.test'), ($2, 'staff@example.test'), ($3, 'outsider@example.test')`,
    [OWNER, STAFF, OUTSIDER],
  );
  await tx.q(
    `insert into auth.sessions (id, user_id, created_at) values ($1, $4, now()), ($2, $5, now()), ($3, $6, now())`,
    [S_OWNER, S_STAFF, S_OUTSIDER, OWNER, STAFF, OUTSIDER],
  );
  await tx.q(
    `insert into public.staff (user_id, full_name, role) values ($1, 'Owner One', 'owner'), ($2, 'Staff Two', 'staff')`,
    [OWNER, STAFF],
  );
  await tx.q(
    `insert into public.leads (id, form, first_name, email) values ($1, 'contact', 'Lead', 'lead@example.test')`,
    [LEAD],
  );
  const [{ last }] = await tx.q<{ last: string | number }>("select coalesce(max(id), 0) as last from public.audit_log");
  logBefore = Number(last);
}

type LogRow = { user_id: string | null; action: string; lead_id: string | null; detail: Record<string, unknown> };
async function newRows(tx: Tx) {
  await tx.as({ role: "postgres" });
  return tx.q<LogRow>("select user_id, action, lead_id, detail from public.audit_log where id > $1 order by id", [
    logBefore,
  ]);
}

type Chain = { rows: number; first_broken: number | null; head_matches: boolean; intact: boolean; head: string };
async function chain(tx: Tx) {
  await tx.as({ role: "postgres" });
  const [{ c }] = await tx.q<{ c: Chain }>("select private.audit_chain_status() as c");
  return c;
}

describe(`people and roles (${ENGINE})`, () => {
  it("a new staff row gets its people row (name and email kept), and joining is logged", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const people = await tx.q(
        "select user_id, full_name, email_at_invite from public.people where user_id in ($1, $2) order by full_name",
        [OWNER, STAFF],
      );
      expect(people).toEqual([
        { user_id: OWNER, full_name: "Owner One", email_at_invite: "owner@example.test" },
        { user_id: STAFF, full_name: "Staff Two", email_at_invite: "staff@example.test" },
      ]);
      // Logged by the trigger, from the SQL editor: no person.
      const [{ n }] = await tx.q<{ n: number }>(
        "select count(*)::int as n from public.audit_log where action = 'member_added' and detail->>'person' in ($1, $2) and user_id is null",
        [OWNER, STAFF],
      );
      expect(n).toBe(2);
    });
  });

  it("a removed member keeps their name in the record; every function refuses them at once", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      await tx.q(`select public.${LEAD_READ}($1)`, [LEAD]);
      await tx.as({ role: "postgres" });
      await tx.q("delete from public.staff where user_id = $1", [STAFF]);
      await tx.as(staffMfa);
      expect(await tx.code(`select public.${LEAD_READ}($1)`, [LEAD])).toBe("42501");
      expect(await tx.code("select public.admin_my_activity(1)")).toBe("42501");
      if (BEFORE_CONTRACT) {
        expect(await tx.q("select public.admin_whoami() as w")).toEqual([{ w: { allowed: false } }]);
      } else {
        const [{ me }] = await tx.q<{ me: object }>("select public.admin_me() as me");
        expect(me).toMatchObject({ allowed: false });
        expect(me).not.toHaveProperty("role");
      }
      await tx.as(ownerMfa);
      const [{ g }] = await tx.q<{ g: { history: { action: string; staff_name: string }[] } }>(
        `select public.${LEAD_READ}($1) as g`,
        [LEAD],
      );
      expect(g.history.map((h) => [h.action, h.staff_name])).toEqual([
        ["view_lead", "Owner One"],
        ["view_lead", "Staff Two"],
      ]);
      expect((await newRows(tx)).map((r) => [r.user_id, r.action, r.detail.person ?? null])).toEqual([
        [STAFF, "view_lead", null],
        [null, "member_removed", STAFF],
        [OWNER, "view_lead", null],
      ]);
    });
  });

  it.runIf(BEFORE_CONTRACT)(
    "admin_whoami: allowed, role and name for a member with MFA; nothing else for anyone else",
    async () => {
      await inTx(db, async (tx) => {
        await seed(tx);
        await tx.as(ownerMfa);
        expect(await tx.q("select public.admin_whoami() as w")).toEqual([
          { w: { allowed: true, role: "owner", name: "Owner One" } },
        ]);
        await tx.as(staffMfa);
        expect(await tx.q("select public.admin_whoami() as w")).toEqual([
          { w: { allowed: true, role: "staff", name: "Staff Two" } },
        ]);
        for (const who of [staffNoMfa, ownerNoMfa, outsiderMfa]) {
          await tx.as(who);
          expect(await tx.q("select public.admin_whoami() as w")).toEqual([{ w: { allowed: false } }]);
        }
        await tx.as({ role: "anon" });
        expect(await tx.code("select public.admin_whoami()")).toBe("42501");
        // It reads nothing about a lead or the log, so it writes no row.
        expect(await newRows(tx)).toEqual([]);
      });
    },
  );

  it("nobody can make themselves owner: no API role can change staff", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      for (const who of [staffMfa, ownerMfa]) {
        await tx.as(who);
        expect(await tx.code("update public.staff set role = 'owner' where user_id = $1", [STAFF])).toBe("42501");
        expect(await tx.code("insert into public.people (user_id, full_name) values ($1, 'X')", [OUTSIDER])).toBe(
          "42501",
        );
        expect(await tx.code("update public.people set full_name = 'X'")).toBe("42501");
      }
      await tx.as({ role: "postgres" });
      expect(await tx.q("select role from public.staff where user_id = $1", [STAFF])).toEqual([{ role: "staff" }]);
    });
  });
});

describe("the last owner (C9)", () => {
  it("the only owner cannot be demoted or removed, even from the SQL editor", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      expect(await tx.code("update public.staff set role = 'staff' where user_id = $1", [OWNER])).toBe("23514");
      expect(await tx.code("delete from public.staff where user_id = $1", [OWNER])).toBe("23514");
      expect(await tx.code("delete from public.staff")).toBe("23514");
      expect(await tx.code("truncate public.staff")).toBe("23514");
      expect(await tx.code("delete from auth.users where id = $1", [OWNER])).not.toBe("ok");
      expect(await tx.q("select role from public.staff where user_id = $1", [OWNER])).toEqual([{ role: "owner" }]);
    });
  });

  it("a staff row cannot move to another person (the role would move without a log row)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      expect(await tx.code("update public.staff set user_id = $1 where user_id = $2", [OUTSIDER, OWNER])).toBe("42501");
      expect(await tx.code("update public.staff set user_id = $1 where user_id = $2", [OUTSIDER, STAFF])).toBe("42501");
      expect(await tx.code("update public.staff set full_name = 'Owner Renamed' where user_id = $1", [OWNER])).toBe(
        "ok",
      );
    });
  });

  it("with two owners, one can step down; each change is logged with from and to", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q("update public.staff set role = 'owner' where user_id = $1", [STAFF]);
      await tx.q("update public.staff set role = 'staff' where user_id = $1", [OWNER]);
      expect(await tx.code("update public.staff set role = 'staff' where user_id = $1", [STAFF])).toBe("23514");
      expect((await newRows(tx)).map((r) => [r.action, r.detail])).toEqual([
        ["role_changed", { person: STAFF, from: "staff", to: "owner" }],
        ["role_changed", { person: OWNER, from: "owner", to: "staff" }],
      ]);
    });
  });
});

describe("the full log is the owner's; My activity is each person's own (C5)", () => {
  it("staff: admin_audit_log refused with no row written; owner: rows, people and the chain check", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      expect(await tx.code("select public.admin_audit_log(1)")).toBe("42501");
      if (BEFORE_CONTRACT) expect(await tx.code("select * from public.admin_audit(1)")).toBe("42501");
      expect(await newRows(tx)).toEqual([]);
      await tx.as(staffMfa);
      await tx.q(`select public.${LEAD_READ}($1)`, [LEAD]);
      await tx.as(ownerMfa);
      type Page = {
        rows: { action: string; staff_name: string | null }[];
        total: number;
        people: unknown[];
        chain: Chain | null;
      };
      const [{ p }] = await tx.q<{ p: Page }>("select public.admin_audit_log(1) as p");
      // The chain is checked only when asked (it reads the whole log).
      expect(p.chain).toBeNull();
      expect(p.rows.slice(0, 2).map((r) => [r.action, r.staff_name])).toEqual([
        ["view_audit", "Owner One"],
        ["view_lead", "Staff Two"],
      ]);
      expect(p.rows.length).toBeLessThanOrEqual(50);
      expect(p.people).toEqual(
        expect.arrayContaining([
          { user_id: OWNER, name: "Owner One" },
          { user_id: STAFF, name: "Staff Two" },
        ]),
      );
      const [{ c }] = await tx.q<{ c: Page }>("select public.admin_audit_log(1, p_check => true) as c");
      expect(c.chain?.intact).toBe(true);
      // The head shown to the owner is the stored head before this view's own row.
      await tx.as({ role: "postgres" });
      const [head] = await tx.q<{ seq: string }>("select seq::text from private.log_chain where log = 'audit_log'");
      const shown = c.chain as unknown as { seq: number; head: string };
      expect(shown.head).toMatch(/^[0-9a-f]{64}$/);
      expect(Number(head.seq)).toBe(shown.seq + 1);
      const [last] = (await newRows(tx)).slice(-1);
      expect(last).toMatchObject({ user_id: OWNER, action: "view_audit", detail: { page: 1, check: true } });
    });
  });

  it("staff see the owner's actions on a lead, with the owner's name", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerMfa);
      await tx.q(BOOK, [LEAD]);
      await tx.as(staffMfa);
      const [{ g }] = await tx.q<{ g: { history: { action: string; staff_name: string }[] } }>(
        `select public.${LEAD_READ}($1) as g`,
        [LEAD],
      );
      expect(g.history.map((h) => [h.action, h.staff_name])).toEqual([
        ["view_lead", "Staff Two"],
        ["status_changed", "Owner One"],
      ]);
    });
  });

  it("owner filters: person, action, lead and dates in Central time; the filters are logged", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      await tx.q(`select public.${LEAD_READ}($1)`, [LEAD]);
      await tx.as(ownerMfa);
      type Page = { rows: { action: string; user_id: string }[]; total: number };
      const [{ p: byStaff }] = await tx.q<{ p: Page }>("select public.admin_audit_log(1, $1) as p", [STAFF]);
      expect(byStaff.rows.map((r) => r.action)).toEqual(["view_lead"]);
      expect(byStaff.total).toBe(1);
      const [{ p: byLead }] = await tx.q<{ p: Page }>("select public.admin_audit_log(1, null, 'view_lead', $1) as p", [
        LEAD,
      ]);
      expect(byLead.total).toBe(1);
      // A day in Central time: today there; tomorrow has nothing yet.
      const [{ today }] = await tx.q<{ today: string }>(
        "select (now() at time zone 'America/Chicago')::date::text as today",
      );
      const [{ p: todayPage }] = await tx.q<{ p: Page }>(
        "select public.admin_audit_log(1, $1, null, null, $2::date, $2::date) as p",
        [STAFF, today],
      );
      expect(todayPage.total).toBe(1);
      const [{ p: tomorrow }] = await tx.q<{ p: Page }>(
        "select public.admin_audit_log(1, null, null, null, $1::date + 1, null) as p",
        [today],
      );
      expect(tomorrow.total).toBe(0);
      const own = (await newRows(tx)).filter((r) => r.action === "view_audit");
      expect(own.map((r) => [r.user_id, r.detail])).toEqual([
        [OWNER, { page: 1, person: STAFF }],
        [OWNER, { page: 1, action: "view_lead", lead: LEAD }],
        [OWNER, { page: 1, person: STAFF, from: today, to: today }],
        [OWNER, { page: 1, from: nextDay(today) }],
      ]);
    });
  });

  it("bad filters are refused before anything is read", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerMfa);
      expect(await tx.code("select public.admin_audit_log(100001)")).toBe("22023");
      expect(await tx.code("select public.admin_audit_log(1, null, $1)", ["x".repeat(41)])).toBe("22023");
      expect(await tx.code("select public.admin_my_activity(100001)")).toBe("22023");
      expect(await newRows(tx)).toEqual([]);
    });
  });

  it("My activity: only the caller's own rows, newest first; reading it is logged", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerMfa);
      await tx.q(`select public.${LEAD_READ}($1)`, [LEAD]);
      await tx.as(staffMfa);
      await tx.q(`select public.${LEAD_READ}($1)`, [LEAD]);
      type Page = { rows: { action: string; lead_id: string | null }[]; total: number };
      const [{ p }] = await tx.q<{ p: Page }>("select public.admin_my_activity(1) as p");
      expect(p.rows.map((r) => r.action)).toEqual(["view_activity", "view_lead"]);
      expect(p.total).toBe(2);
      expect(JSON.stringify(p)).not.toContain(OWNER);
      for (const who of [staffNoMfa, outsiderMfa]) {
        await tx.as(who);
        expect(await tx.code("select public.admin_my_activity(1)")).toBe("42501");
      }
    });
  });
});

describe("the log only grows (C3)", () => {
  it("as the owner through the API: no update, delete or truncate", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerMfa);
      await tx.q(`select public.${LEAD_READ}($1)`, [LEAD]);
      for (const sql of [
        "update public.audit_log set action = 'export'",
        "delete from public.audit_log",
        "truncate public.audit_log",
      ]) {
        expect(await tx.code(sql), sql).toBe("42501");
      }
      // Not even the functions' owner role.
      await tx.q("set local role lead_admin");
      expect(await tx.code("update public.audit_log set action = 'export'")).toBe("42501");
      expect(await tx.code("delete from public.audit_log")).toBe("42501");
      expect(await newRows(tx)).toHaveLength(1);
    });
  });

  it("as postgres (the SQL editor): update, delete and truncate are refused by the triggers", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      expect(
        await tx.code(
          "update public.audit_log set action = 'export' where id = (select max(id) from public.audit_log)",
        ),
      ).toBe("42501");
      expect(await tx.code("delete from public.audit_log where id = (select max(id) from public.audit_log)")).toBe(
        "42501",
      );
      expect(await tx.code("truncate public.audit_log")).toBe("42501");
      // A lead's delete still works and is logged (the log has no foreign key to leads).
      await tx.q("delete from public.leads where id = $1", [LEAD]);
      expect((await newRows(tx)).map((r) => [r.action, r.lead_id])).toEqual([["deleted", LEAD]]);
    });
  });
});

describe("the chain (L1)", () => {
  it("every row links to the one before; the writer cannot choose the chain columns", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q(
        `insert into public.audit_log (action, detail, chain_seq, prev_hash, hash) values ('view_list', '{}', 1, '\\x00', '\\x00')`,
      );
      const rows = await tx.q<{ chain_seq: string; prev_hash: string; hash: string; before: string | null }>(
        `select chain_seq::text, encode(prev_hash, 'hex') as prev_hash, encode(hash, 'hex') as hash,
                encode(lag(hash) over (order by chain_seq), 'hex') as before
         from public.audit_log order by chain_seq`,
      );
      for (const [i, r] of rows.entries()) {
        expect(Number(r.chain_seq)).toBe(i + 1);
        expect(r.prev_hash).toBe(r.before ?? "0".repeat(64));
        expect(r.hash).toMatch(/^[0-9a-f]{64}$/);
      }
      const c = await chain(tx);
      expect(c).toMatchObject({ rows: rows.length, first_broken: null, head_matches: true, intact: true });
      expect(c.head).toBe(rows.at(-1)?.hash);
    });
  });

  it("a row changed after dropping the protection shows as broken, from that row on", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerMfa);
      await tx.q(`select public.${LEAD_READ}($1)`, [LEAD]);
      await tx.as({ role: "postgres" });
      const [{ seq }] = await tx.q<{ seq: string }>("select max(chain_seq)::text as seq from public.audit_log");
      await tx.q("alter table public.audit_log disable trigger audit_log_add_only");
      await tx.q("update public.audit_log set action = 'export' where chain_seq = $1", [seq]);
      expect(await chain(tx)).toMatchObject({ first_broken: Number(seq), intact: false });
    });
  });

  it("a deleted row, or a deleted newest row, shows too", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerMfa);
      await tx.q(`select public.${LEAD_READ}($1)`, [LEAD]);
      await tx.q(`select public.${LEAD_READ}($1)`, [LEAD]);
      await tx.as({ role: "postgres" });
      await tx.q("alter table public.audit_log disable trigger audit_log_add_only");
      const [{ seq }] = await tx.q<{ seq: string }>("select max(chain_seq)::text as seq from public.audit_log");
      await tx.q("delete from public.audit_log where chain_seq = $1", [seq]);
      // The newest row is gone: every remaining row still links, but the head does not.
      expect(await chain(tx)).toMatchObject({ first_broken: null, head_matches: false, intact: false });
      await tx.q("delete from public.audit_log where chain_seq = $1", [Number(seq) - 2]);
      expect(await chain(tx)).toMatchObject({ first_broken: Number(seq) - 1, intact: false });
    });
  });
});

describe(`changes in Supabase Auth (C2, ${ENGINE})`, () => {
  it("authenticator added, removed and password changed are logged for the firm's people only", async (ctx) => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const triggers = await tx.q<{ tgname: string }>(
        `select tgname from pg_trigger where tgname in ('audit_mfa_change', 'audit_password_change') order by 1`,
      );
      // Which case this database is (the pull request reports it): the triggers, or the
      // fallback of C2 when Supabase refused them.
      console.info(
        `[C2] auth triggers on ${ENGINE}: ${triggers.length === 2 ? "present" : "refused, fallback applies"}`,
      );
      if (triggers.length !== 2) {
        ctx.skip();
        return;
      }
      await seed(tx);
      const factor = crypto.randomUUID();
      const other = crypto.randomUUID();
      await tx.q(
        `insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
         values ($1, $2, 'phone', 'totp', 'unverified', now(), now()), ($3, $4, 'phone', 'totp', 'unverified', now(), now())`,
        [factor, STAFF, other, OUTSIDER],
      );
      await tx.q("update auth.mfa_factors set status = 'verified' where id in ($1, $2)", [factor, other]);
      await tx.q("delete from auth.mfa_factors where id in ($1, $2)", [factor, other]);
      // Any change of the stored hash counts; the value is a placeholder, not a password.
      await tx.q("update auth.users set encrypted_password = md5(random()::text) where id in ($1, $2)", [
        STAFF,
        OUTSIDER,
      ]);
      // Made by Supabase Auth itself (no signed-in person on its connection): no `by`.
      expect((await newRows(tx)).map((r) => [r.user_id, r.action, r.detail])).toEqual([
        [STAFF, "mfa_enrolled", { factor_id: factor, type: "totp" }],
        [STAFF, "mfa_removed", { factor_id: factor, type: "totp" }],
        [STAFF, "password_changed", {}],
      ]);
      // Made for them by a signed-in owner (Stage 5's reset): `by` names the owner.
      await tx.q(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify({ sub: OWNER, role: "authenticated" }),
      ]);
      await tx.q("update auth.users set encrypted_password = md5(random()::text) where id = $1", [STAFF]);
      await tx.q(`select set_config('request.jwt.claims', '', true)`);
      expect((await newRows(tx)).at(-1)).toMatchObject({
        user_id: STAFF,
        action: "password_changed",
        detail: { by: OWNER },
      });
    });
  });
});

describe(`the cost of one log write with the chain (${ENGINE})`, () => {
  // A measurement, not a check of speed alone: given time to finish when the whole suite
  // runs at once (the limit below is the check).
  it("measured against the same table without the chain", { timeout: 60_000 }, async () => {
    // Small batches: inside one transaction (the test's), every write leaves an old version
    // of the chain's head row that cannot be cleaned up until the end, so long batches
    // measure that pile-up, not a request's one write (each request is its own transaction).
    const N = 100;
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      // The same table, indexes and defaults, but none of the triggers (LIKE copies no
      // trigger): the cost of the chain is the difference.
      await tx.q("create temp table plain_log (like public.audit_log including all) on commit drop");
      const chained = `insert into public.audit_log (action, detail)
                       select 'view_list', jsonb_build_object('page', i, 'rows', 25) from generate_series(1, ${N}) as i`;
      const plain = (from: number) => `insert into plain_log (action, detail, chain_seq, prev_hash, hash)
                       select 'view_list', jsonb_build_object('page', i, 'rows', 25), i, decode('00', 'hex'), decode('00', 'hex')
                       from generate_series(${from}, ${from + N - 1}) as i`;
      await tx.q(chained); // warm-up
      await tx.q(plain(1));
      // The best of five batches each: the code's own cost, not the machine's other work
      // (the whole suite runs in parallel). The limit itself is unchanged.
      const time = async (sql: string) => {
        const t = performance.now();
        await tx.q(sql);
        return ((performance.now() - t) * 1000) / N;
      };
      let withChain = Infinity;
      let without = Infinity;
      for (let round = 1; round <= 5; round++) {
        withChain = Math.min(withChain, await time(chained));
        without = Math.min(without, await time(plain(round * N + 1)));
      }
      // Checking the whole chain (the owner's Audit log page), per row.
      const [{ n }] = await tx.q<{ n: number }>("select count(*)::int as n from public.audit_log");
      const t3 = performance.now();
      await tx.q("select private.audit_chain_status()");
      const verify = ((performance.now() - t3) * 1000) / n;
      console.info(
        `[L1] ${ENGINE}: one log write ${withChain.toFixed(0)} µs with the chain, ${without.toFixed(0)} µs without ` +
          `(+${(withChain - without).toFixed(0)} µs); checking the chain ${verify.toFixed(1)} µs per row (${n} rows)`,
      );
      expect((await chain(tx)).intact).toBe(true);
      expect(withChain).toBeLessThan(2000);
    });
  });
});

function nextDay(day: string) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
