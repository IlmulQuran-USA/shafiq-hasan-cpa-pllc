import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { BEFORE_CONTRACT, inTx, openDb, type Identity, type Tx } from "./harness";

vi.mock("server-only", () => ({}));

/*
 * Admin v2, Stage 5: team and settings
 * (supabase/migrations/20261211120000_admin_v2_team_settings.sql, docs/admin-v2-plan.md
 * C8, C9, C10, C12, E1 to E3, F). Runs on PGlite locally and in "check", and on the
 * Supabase image in the "database" job.
 */

const ENGINE = process.env.DB_TEST_URL ? "Supabase image" : "PGlite";

const id = () => crypto.randomUUID();
/** Owner with an authenticator; a second owner with one; an owner without one. */
const OWNER = id();
const OWNER2 = id();
const OWNER_N = id();
/** Staff: with an authenticator, without one, with only an unfinished set-up. */
const STAFF_F = id();
const STAFF_N = id();
const STAFF_U = id();
/** A former member (removed before), an account that never was a person, an outsider. */
const FORMER = id();
const STRANGER = id();
const OUTSIDER = id();
const PEOPLE = [OWNER, OWNER2, OWNER_N, STAFF_F, STAFF_N, STAFF_U, FORMER, OUTSIDER];
const session = new Map([...PEOPLE, STRANGER].map((u) => [u, id()]));
const S_OLD = id(); // STAFF_N's session from more than 8 hours ago

const nowS = () => Math.floor(Date.now() / 1000);
const as = (sub: string, aal: "aal1" | "aal2", codeAt?: number): Identity => ({
  role: "authenticated",
  sub,
  session: session.get(sub)!,
  aal,
  codeAt,
});
/** An owner at aal2 with a code from just now (L2). */
const ownerNow = (sub = OWNER) => as(sub, "aal2", nowS());
const REASON = "Left the firm at the end of the season.";

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => {
  db = await openDb();
}, 60_000);
afterAll(async () => {
  await db?.close();
});

let logBefore = 0;

async function seed(tx: Tx, { policy = "required" }: { policy?: "required" | "optional" } = {}) {
  await tx.as({ role: "postgres" });
  // Every account accepted its invitation and signed in yesterday (tests change that where they need to).
  await tx.q(
    `insert into auth.users (id, email, email_confirmed_at, last_sign_in_at)
     select u, e, now() - interval '30 days', now() - interval '1 day' from unnest($1::uuid[], $2::text[]) as t(u, e)`,
    [
      [...PEOPLE, STRANGER],
      [
        "owner@example.test",
        "owner2@example.test",
        "owner3@example.test",
        "staff.f@example.test",
        "staff.n@example.test",
        "staff.u@example.test",
        "former@example.test",
        "outsider@example.test",
        "stranger@example.test",
      ],
    ],
  );
  await tx.q(
    `insert into auth.sessions (id, user_id, created_at) select s, u, now() from unnest($1::uuid[], $2::uuid[]) as t(s, u)`,
    [[...session.values()], [...session.keys()]],
  );
  await tx.q(
    `insert into auth.sessions (id, user_id, created_at) values ($1, $2, now() - interval '8 hours 1 minute')`,
    [S_OLD, STAFF_N],
  );
  await tx.q(
    `insert into public.staff (user_id, full_name, role) values
       ($1, 'Owner One', 'owner'), ($2, 'Owner Two', 'owner'), ($3, 'Owner Three', 'owner'),
       ($4, 'Staff Factor', 'staff'), ($5, 'Staff None', 'staff'), ($6, 'Staff Unfinished', 'staff'),
       ($7, 'Former Member', 'staff')`,
    [OWNER, OWNER2, OWNER_N, STAFF_F, STAFF_N, STAFF_U, FORMER],
  );
  await tx.q("delete from public.staff where user_id = $1", [FORMER]);
  for (const [user, status] of [
    [OWNER, "verified"],
    [OWNER2, "verified"],
    [STAFF_F, "verified"],
    [STAFF_U, "unverified"],
  ] as const) {
    await tx.q(
      `insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
       values ($1, $2, $3, 'totp', $4, now(), now())`,
      [id(), user, `phone-${user.slice(0, 8)}`, status],
    );
  }
  await tx.q("update public.firm_settings set mfa_policy = $1", [policy]);
  const [{ last }] = await tx.q<{ last: string | number }>("select coalesce(max(id), 0) as last from public.audit_log");
  logBefore = Number(last);
}

type LogRow = { user_id: string | null; action: string; detail: Record<string, unknown> };
async function newRows(tx: Tx) {
  await tx.as({ role: "postgres" });
  return tx.q<LogRow>("select user_id, action, detail from public.audit_log where id > $1 order by id", [logBefore]);
}
async function rule(tx: Tx, who: Identity) {
  await tx.as(who);
  const [{ ok }] = await tx.q<{ ok: boolean }>("select public.is_staff_mfa() as ok");
  const [{ me }] = await tx.q<{ me: Record<string, unknown> }>("select public.admin_me() as me");
  return { ok, me };
}
async function setPolicy(tx: Tx, policy: "required" | "optional") {
  await tx.as({ role: "postgres" });
  await tx.q("update public.firm_settings set mfa_policy = $1", [policy]);
}

describe(`E1 to E3: the firm's sign-in rule, in the database (${ENGINE})`, () => {
  const cases: [number, string, "required" | "optional", string, "aal1" | "aal2", boolean, boolean][] = [
    // #, case, policy, person, aal, allowed, has_factor
    [1, "Required, staff with factor, aal1", "required", STAFF_F, "aal1", false, true],
    [2, "Required, staff with factor, aal2", "required", STAFF_F, "aal2", true, true],
    [3, "Required, staff without factor, aal1", "required", STAFF_N, "aal1", false, false],
    [4, "Optional, staff with factor, aal1", "optional", STAFF_F, "aal1", false, true],
    [5, "Optional, staff with factor, aal2", "optional", STAFF_F, "aal2", true, true],
    [6, "Optional, staff without factor, aal1", "optional", STAFF_N, "aal1", true, false],
    [7, "Optional, owner without factor, aal1", "optional", OWNER_N, "aal1", false, false],
    [8, "Optional, owner with factor, aal1", "optional", OWNER, "aal1", false, true],
    [9, "Owner, aal2, required", "required", OWNER, "aal2", true, true],
    [9, "Owner, aal2, optional", "optional", OWNER, "aal2", true, true],
    [11, "Only an unverified factor, optional, staff, aal1", "optional", STAFF_U, "aal1", true, false],
    [11, "Only an unverified factor, required, staff, aal1", "required", STAFF_U, "aal1", false, false],
  ];
  for (const [n, label, policy, person, aal, allowed, hasFactor] of cases) {
    it(`case ${n}: ${label} → ${allowed ? "allowed" : "refused"}`, async () => {
      await inTx(db, async (tx) => {
        await seed(tx, { policy });
        const { ok, me } = await rule(tx, as(person, aal));
        expect(ok).toBe(allowed);
        expect(me.allowed).toBe(allowed);
        expect(me.has_factor).toBe(hasFactor);
        if (allowed) {
          expect(me.policy).toBe(policy);
          expect(me.role).toBe(person === OWNER ? "owner" : "staff");
        } else {
          // Refused: nothing about the person but whether to ask for the code or a set-up.
          expect(Object.keys(me).sort()).toEqual(["allowed", "has_factor"]);
        }
        // The rule is the one every function and policy uses: the leads follow it.
        await tx.as(as(person, aal));
        expect(await tx.code("select public.admin_leads()")).toBe(allowed ? "ok" : "42501");
        const rows = await newRows(tx);
        expect(rows.map((r) => r.action)).toEqual(allowed ? ["view_list"] : []);
      });
    });
  }

  it("case 6 sees and works the leads, and its view is logged with its own id", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { policy: "optional" });
      await tx.as(as(STAFF_N, "aal1"));
      await tx.q("select public.admin_my_activity(1)");
      expect((await newRows(tx)).map((r) => [r.user_id, r.action])).toEqual([[STAFF_N, "view_activity"]]);
    });
  });

  it("case 10: Optional → Required while case 6 is signed in: the next call is refused", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { policy: "optional" });
      expect((await rule(tx, as(STAFF_N, "aal1"))).ok).toBe(true);
      await setPolicy(tx, "required");
      const { ok, me } = await rule(tx, as(STAFF_N, "aal1"));
      expect(ok).toBe(false);
      expect(me).toEqual({ allowed: false, has_factor: false });
      await tx.as(as(STAFF_N, "aal1"));
      expect(await tx.code("select public.admin_leads()")).toBe("42501");
    });
  });

  it("a staff member who sets up an authenticator must pass it from the next request on", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { policy: "optional" });
      expect((await rule(tx, as(STAFF_N, "aal1"))).ok).toBe(true);
      await tx.as({ role: "postgres" });
      await tx.q(
        `insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
         values ($1, $2, 'new phone', 'totp', 'verified', now(), now())`,
        [id(), STAFF_N],
      );
      expect((await rule(tx, as(STAFF_N, "aal1"))).ok).toBe(false);
      expect((await rule(tx, as(STAFF_N, "aal2"))).ok).toBe(true);
    });
  });

  it("the password-only branch keeps every other part of the rule: session, 8 hours, staff row", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { policy: "optional" });
      const old: Identity = { role: "authenticated", sub: STAFF_N, session: S_OLD, aal: "aal1" };
      const gone: Identity = { role: "authenticated", sub: STAFF_N, session: id(), aal: "aal1" };
      const others: Identity = { role: "authenticated", sub: STAFF_N, session: session.get(STAFF_F)!, aal: "aal1" };
      for (const who of [old, gone, others]) expect((await rule(tx, who)).ok).toBe(false);
      // Not a member: never, with or without a factor.
      expect((await rule(tx, as(OUTSIDER, "aal1"))).ok).toBe(false);
      expect((await rule(tx, as(FORMER, "aal1"))).ok).toBe(false);
      expect((await rule(tx, as(FORMER, "aal2"))).ok).toBe(false);
    });
  });

  it("case 12: no function lets staff remove an authenticator; reset by a staff member is refused and logs nothing", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { policy: "optional" });
      await tx.as(as(STAFF_F, "aal2", nowS()));
      expect(await tx.code("select public.team_reset_mfa($1)", [STAFF_F])).toBe("42501");
      expect(await tx.code("delete from auth.mfa_factors")).toBe("42501");
      expect(await newRows(tx)).toEqual([]);
      const [{ n }] = await tx.q<{ n: number }>("select count(*)::int as n from auth.mfa_factors where user_id = $1", [
        STAFF_F,
      ]);
      expect(n).toBe(1);
    });
  });

  it("case 13: a policy change without the warning ticked is refused; nothing changes or is logged", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerNow());
      expect(await tx.code("select public.settings_set_mfa_policy('optional', false)")).toBe("AD013");
      expect(await tx.code("select public.settings_set_mfa_policy('optional', null)")).toBe("AD013");
      expect(await tx.code("select public.settings_set_mfa_policy('sometimes', true)")).toBe("22023");
      await tx.as({ role: "postgres" });
      expect(await tx.q("select mfa_policy from public.firm_settings")).toEqual([{ mfa_policy: "required" }]);
      expect(await newRows(tx)).toEqual([]);
    });
  });

  it("case 14: staff cannot change the policy (42501), even with a fresh code", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(as(STAFF_F, "aal2", nowS()));
      expect(await tx.code("select public.settings_set_mfa_policy('optional', true)")).toBe("42501");
      expect(await newRows(tx)).toEqual([]);
    });
  });

  it("the owner changes the policy with a fresh code and the tick; logged from and to; the same again logs nothing", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(as(OWNER, "aal2", nowS() - 400));
      expect(await tx.code("select public.settings_set_mfa_policy('optional', true)")).toBe("AD001");
      await tx.as(ownerNow());
      expect(await tx.q("select public.settings_set_mfa_policy('optional', true) as p")).toEqual([{ p: "optional" }]);
      await tx.q("select public.settings_set_mfa_policy('optional', true)");
      await tx.q("select public.settings_set_mfa_policy('required', true)");
      expect(await newRows(tx)).toEqual([
        { user_id: OWNER, action: "mfa_policy_changed", detail: { from: "required", to: "optional" } },
        { user_id: OWNER, action: "mfa_policy_changed", detail: { from: "optional", to: "required" } },
      ]);
    });
  });

  it("a change in the SQL editor is logged with no person; the one row cannot be removed, added or emptied", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await setPolicy(tx, "optional");
      expect(await newRows(tx)).toEqual([
        { user_id: null, action: "mfa_policy_changed", detail: { from: "required", to: "optional" } },
      ]);
      await tx.as({ role: "postgres" });
      expect(await tx.code("delete from public.firm_settings")).toBe("42501");
      expect(await tx.code("insert into public.firm_settings (id) values (true)")).toBe("42501");
      expect(await tx.code("truncate public.firm_settings")).toBe("42501");
      expect(await tx.q("select count(*)::int as n from public.firm_settings")).toEqual([{ n: 1 }]);
    });
  });

  it("an owner at aal1 is refused every team and settings function, under either policy", async () => {
    for (const policy of ["required", "optional"] as const) {
      await inTx(db, async (tx) => {
        await seed(tx, { policy });
        await tx.as(as(OWNER, "aal1", nowS()));
        expect(await tx.code("select public.team_list()")).toBe("42501");
        expect(await tx.code("select public.settings_set_mfa_policy('required', true)")).toBe("42501");
        expect(await newRows(tx)).toEqual([]);
      });
    }
  });
});

describe(`point 7: for an owner at aal2 the rule answers exactly as before (${ENGINE})`, () => {
  // The Stage 4 rule (supabase/migrations/20261209084355_admin_access.sql), word for word,
  // as a temporary function, beside the new one, over every case of session and person.
  const OLD_RULE = `
    create function pg_temp.old_rule() returns boolean language sql stable as $$
      select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
         and exists (select 1 from public.staff s where s.user_id = (select auth.uid()))
         and exists (
               select 1 from auth.sessions a
               where a.id::text = (select auth.jwt() ->> 'session_id')
                 and a.user_id = (select auth.uid())
                 and (a.not_after is null or a.not_after > now())
                 and a.created_at > now() - interval '8 hours'
             );
    $$`;

  it("every person, session and policy at aal2: the new rule equals the old one", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.q(OLD_RULE);
      const sessions = [...session.values(), S_OLD, id()];
      let compared = 0;
      for (const policy of ["required", "optional"] as const) {
        await setPolicy(tx, policy);
        for (const sub of [...PEOPLE, STRANGER]) {
          for (const sid of sessions) {
            await tx.q("select set_config('request.jwt.claims', $1, true)", [
              JSON.stringify({ sub, role: "authenticated", aal: "aal2", session_id: sid }),
            ]);
            const [{ a, b }] = await tx.q<{ a: boolean; b: boolean }>(
              "select public.is_staff_mfa() as a, pg_temp.old_rule() as b",
            );
            expect(a, `${policy} ${sub} ${sid}`).toBe(b);
            compared += 1;
          }
        }
      }
      expect(compared).toBe(2 * 9 * 11);
    });
  });

  it("at aal1 the new rule differs from the old one only for staff without a verified authenticator under Optional", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.q(OLD_RULE);
      const differs: string[] = [];
      for (const policy of ["required", "optional"] as const) {
        await setPolicy(tx, policy);
        for (const sub of [...PEOPLE, STRANGER]) {
          await tx.q("select set_config('request.jwt.claims', $1, true)", [
            JSON.stringify({ sub, role: "authenticated", aal: "aal1", session_id: session.get(sub) }),
          ]);
          const [{ a, b }] = await tx.q<{ a: boolean; b: boolean }>(
            "select public.is_staff_mfa() as a, pg_temp.old_rule() as b",
          );
          expect(b).toBe(false);
          if (a !== b) differs.push(`${policy}:${sub}`);
        }
      }
      expect(differs.sort()).toEqual([`optional:${STAFF_N}`, `optional:${STAFF_U}`].sort());
    });
  });

  // The Stage 4 app's functions were dropped by the contract (Stage 8): before it only.
  it.runIf(BEFORE_CONTRACT)(
    "the live (Stage 4) app's calls answer an owner at aal2 as before: admin_whoami's answer is unchanged",
    async () => {
      await inTx(db, async (tx) => {
        await seed(tx);
        await tx.as(ownerNow());
        const [{ me }] = await tx.q<{ me: object }>("select public.admin_whoami() as me");
        expect(me).toEqual({ allowed: true, role: "owner", name: "Owner One" });
        for (const sql of [
          "select public.admin_leads()",
          "select public.admin_audit_log(1)",
          "select public.admin_my_activity(1)",
          "select * from public.admin_audit(1)",
          "select * from public.admin_export_leads(null)",
        ]) {
          expect(await tx.code(sql), sql).toBe("ok");
        }
        // And it refuses staff at aal1 as before, whatever the policy (the live app sends
        // them to the code or set-up screen before it asks).
        await setPolicy(tx, "optional");
        await tx.as(as(STAFF_F, "aal1"));
        expect(await tx.q("select public.admin_whoami() as me")).toEqual([{ me: { allowed: false } }]);
      });
    },
  );
});

describe(`the team: owner only, each step logged (C8, C12, ${ENGINE})`, () => {
  const calls: [string, string, unknown[]][] = [
    ["team_list", "select public.team_list()", []],
    ["team_begin_invite", "select public.team_begin_invite('new@example.test', 'New Person', 'staff')", []],
    ["team_add_member", "select public.team_add_member($1, 'stranger@example.test', 'Stranger', 'staff')", [STRANGER]],
    ["team_set_role", "select public.team_set_role($1, 'owner')", [STAFF_F]],
    ["team_remove", `select public.team_remove($1, '${REASON}')`, [STAFF_N]],
    ["team_withdraw_invite", "select public.team_withdraw_invite($1)", [STAFF_N]],
    ["team_resend_invite", "select public.team_resend_invite($1)", [STAFF_N]],
    ["team_restore", "select public.team_restore($1, 'staff')", [FORMER]],
    ["team_log_sign_in", "select public.team_log_sign_in($1, true, true)", [FORMER]],
    ["team_reset_mfa", "select public.team_reset_mfa($1)", [STAFF_F]],
    ["settings_set_mfa_policy", "select public.settings_set_mfa_policy('optional', true)", []],
  ];

  const refused: [string, Identity][] = [
    ["signed out (anon)", { role: "anon" }],
    ["staff with MFA and a fresh code", as(STAFF_F, "aal2", nowS())],
    ["staff at aal1 allowed by Optional", as(STAFF_N, "aal1", nowS())],
    ["not a member", as(OUTSIDER, "aal2", nowS())],
    ["a removed member with a live aal2 session", as(FORMER, "aal2", nowS())],
    ["an owner at aal1", as(OWNER, "aal1", nowS())],
  ];
  for (const [label, who] of refused) {
    it(`${label}: every team and settings function is refused (42501), nothing changes, nothing is logged`, async () => {
      await inTx(db, async (tx) => {
        await seed(tx, { policy: "optional" });
        await tx.as(who);
        for (const [name, sql, params] of calls) expect(await tx.code(sql, params), name).toBe("42501");
        expect(await newRows(tx)).toEqual([]);
        await tx.as({ role: "postgres" });
        expect(await tx.q("select count(*)::int as n from public.staff")).toEqual([{ n: 6 }]);
        expect(await tx.q("select mfa_policy from public.firm_settings")).toEqual([{ mfa_policy: "optional" }]);
      });
    });
  }

  it("an owner whose last code is older than 5 minutes is asked for a new one (AD001) by every change; nothing is logged", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(as(OWNER, "aal2", nowS() - 301));
      for (const [name, sql, params] of calls) {
        if (name === "team_list" || name === "team_log_sign_in") continue;
        expect(await tx.code(sql, params), name).toBe("AD001");
      }
      expect(await newRows(tx)).toEqual([]);
    });
  });

  it("team_list: every person, current and former, with what the Team page shows; one view_team row", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { policy: "optional" });
      await tx.as({ role: "postgres" });
      await tx.q("update auth.users set last_sign_in_at = null, email_confirmed_at = null where id = $1", [STAFF_U]);
      await tx.q("update auth.users set banned_until = now() + interval '100 years' where id = $1", [FORMER]);
      await tx.as(as(OWNER, "aal2"));
      const [{ list }] = await tx.q<{ list: { rows: Record<string, unknown>[]; policy: string; me: string } }>(
        "select public.team_list() as list",
      );
      expect(list.policy).toBe("optional");
      expect(list.me).toBe(OWNER);
      const byId = new Map(list.rows.map((r) => [r.user_id, r]));
      expect([...byId.keys()].sort()).toEqual([OWNER, OWNER2, OWNER_N, STAFF_F, STAFF_N, STAFF_U, FORMER].sort());
      expect(byId.get(STAFF_F)).toMatchObject({
        name: "Staff Factor",
        email: "staff.f@example.test",
        role: "staff",
        has_factor: true,
        removed: false,
        accepted: true,
        banned: false,
      });
      expect(byId.get(STAFF_F)?.last_sign_in_at).toBeTruthy();
      expect(byId.get(STAFF_U)).toMatchObject({ has_factor: false, accepted: false, last_sign_in_at: null });
      expect(byId.get(FORMER)).toMatchObject({ role: null, removed: true, banned: true });
      // Current members first, owners before staff; the former member last.
      expect(list.rows.at(-1)?.user_id).toBe(FORMER);
      expect(list.rows.slice(0, 3).every((r) => r.role === "owner")).toBe(true);
      expect(await newRows(tx)).toEqual([{ user_id: OWNER, action: "view_team", detail: {} }]);
    });
  });

  it("invite: member_invited is written before the email; after Auth made the account, the person is added (member_added)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerNow());
      const [{ r }] = await tx.q<{ r: object }>(
        "select public.team_begin_invite('  New.Person@Example.TEST ', ' New Person ', 'staff') as r",
      );
      expect(r).toEqual({ mode: "invite", user_id: null, accepted: false });
      expect(await newRows(tx)).toEqual([
        { user_id: OWNER, action: "member_invited", detail: { email: "new.person@example.test", role: "staff" } },
      ]);
      // Supabase Auth made the account and sent the email (the app's step two).
      const created = id();
      await tx.as({ role: "postgres" });
      await tx.q("insert into auth.users (id, email) values ($1, 'new.person@example.test')", [created]);
      await tx.as(ownerNow());
      expect(
        await tx.code("select public.team_add_member($1, 'other@example.test', 'New Person', 'staff')", [created]),
      ).toBe("22023");
      await tx.q("select public.team_add_member($1, 'New.Person@example.test', 'New Person', 'staff')", [created]);
      expect(
        await tx.code("select public.team_add_member($1, 'new.person@example.test', 'New Person', 'staff')", [created]),
      ).toBe("AD010");
      expect(await tx.code("select public.team_add_member($1, 'x@example.test', 'X', 'staff')", [id()])).toBe("P0002");
      const rows = await newRows(tx);
      expect(rows.slice(1)).toEqual([
        { user_id: OWNER, action: "member_added", detail: { person: created, role: "staff" } },
      ]);
      await tx.as({ role: "postgres" });
      expect(await tx.q("select full_name, email_at_invite from public.people where user_id = $1", [created])).toEqual([
        { full_name: "New Person", email_at_invite: "new.person@example.test" },
      ]);
      expect(await tx.q("select role::text, added_by from public.staff where user_id = $1", [created])).toEqual([
        { role: "staff", added_by: OWNER },
      ]);
    });
  });

  it("one account per person: a current member's address is refused; an address Auth knows reuses that account", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerNow());
      expect(await tx.code("select public.team_begin_invite('STAFF.F@example.test', 'Twice', 'staff')")).toBe("AD010");
      // The stranger's account exists in Auth but was never a person: no new account.
      const [{ r }] = await tx.q<{ r: object }>(
        "select public.team_begin_invite('stranger@example.test', 'Stranger', 'owner') as r",
      );
      expect(r).toEqual({ mode: "invite", user_id: STRANGER, accepted: true });
      for (const bad of ["not-an-email", "a@b", "two words@example.test", `${"x".repeat(250)}@example.test`]) {
        expect(await tx.code("select public.team_begin_invite($1, 'Name', 'staff')", [bad]), bad).toBe("22023");
      }
      expect(await tx.code("select public.team_begin_invite('ok@example.test', '   ', 'staff')")).toBe("22023");
      expect((await newRows(tx)).map((x) => x.action)).toEqual(["member_invited"]);
    });
  });

  it("one account per person: a former member's address becomes a restore of the same account (member_restored)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerNow());
      const [{ r }] = await tx.q<{ r: object }>(
        "select public.team_begin_invite('Former@example.test', 'Someone New', 'owner') as r",
      );
      expect(r).toEqual({ mode: "restore", user_id: FORMER });
      expect(await newRows(tx)).toEqual([]);
      await tx.as(ownerNow());
      const [{ back }] = await tx.q<{ back: object }>("select public.team_restore($1, 'staff') as back", [FORMER]);
      expect(back).toEqual({ restored: true, email: "former@example.test", accepted: true });
      // Asked again (the retry of lifting the ban): nothing changes.
      const [{ again }] = await tx.q<{ again: object }>("select public.team_restore($1, 'owner') as again", [FORMER]);
      expect(again).toMatchObject({ restored: false });
      expect(await tx.code("select public.team_restore($1, 'staff')", [STRANGER])).toBe("P0002");
      expect(await newRows(tx)).toEqual([
        { user_id: OWNER, action: "member_restored", detail: { person: FORMER, role: "staff" } },
      ]);
      await tx.as({ role: "postgres" });
      expect(
        await tx.q("select count(*)::int as n from public.people where lower(email_at_invite) = 'former@example.test'"),
      ).toEqual([{ n: 1 }]);
      expect(await tx.q("select full_name, role::text from public.staff where user_id = $1", [FORMER])).toEqual([
        { full_name: "Former Member", role: "staff" },
      ]);
    });
  });

  it("role: logged from and to; the last owner cannot be made staff (23514); a non-member is P0002", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerNow());
      await tx.q("select public.team_set_role($1, 'owner')", [STAFF_F]);
      await tx.q("select public.team_set_role($1, 'owner')", [STAFF_F]); // no change, no row
      await tx.q("select public.team_set_role($1, 'staff')", [OWNER2]);
      await tx.q("select public.team_set_role($1, 'staff')", [OWNER_N]);
      await tx.q("select public.team_set_role($1, 'staff')", [STAFF_F]);
      // Only OWNER is an owner now: no screen can make them staff.
      expect(await tx.code("select public.team_set_role($1, 'staff')", [OWNER])).toBe("23514");
      expect(await tx.code("select public.team_set_role($1, 'staff')", [FORMER])).toBe("P0002");
      expect((await newRows(tx)).map((r) => [r.action, r.detail])).toEqual([
        ["role_changed", { person: STAFF_F, from: "staff", to: "owner" }],
        ["role_changed", { person: OWNER2, from: "owner", to: "staff" }],
        ["role_changed", { person: OWNER_N, from: "owner", to: "staff" }],
        ["role_changed", { person: STAFF_F, from: "owner", to: "staff" }],
      ]);
    });
  });

  it("remove: access, sessions and the log row go together; their open browser is refused on its next request", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      // The member is working (aal2, live session).
      await tx.as(as(STAFF_F, "aal2"));
      expect(await tx.code("select public.admin_leads()")).toBe("ok");
      await tx.as(ownerNow());
      const [{ r }] = await tx.q<{ r: object }>("select public.team_remove($1, $2) as r", [STAFF_F, REASON]);
      expect(r).toEqual({ removed: true, sessions: 1 });
      // Their next request, with the same token: refused, and nothing logged for them.
      await tx.as(as(STAFF_F, "aal2"));
      expect(await tx.code("select public.admin_leads()")).toBe("42501");
      expect(await tx.q("select public.admin_me() as me")).toEqual([{ me: { allowed: false, has_factor: true } }]);
      const rows = await newRows(tx);
      expect(rows.slice(1)).toEqual([
        { user_id: OWNER, action: "member_removed", detail: { person: STAFF_F, role: "staff", reason: REASON } },
      ]);
      await tx.as({ role: "postgres" });
      expect(await tx.q("select count(*)::int as n from auth.sessions where user_id = $1", [STAFF_F])).toEqual([
        { n: 0 },
      ]);
      // The account and the name stay (R4); the history still shows the name.
      expect(await tx.q("select full_name from public.people where user_id = $1", [STAFF_F])).toEqual([
        { full_name: "Staff Factor" },
      ]);
      expect(await tx.q("select count(*)::int as n from auth.users where id = $1", [STAFF_F])).toEqual([{ n: 1 }]);
      await tx.as(as(OWNER, "aal2"));
      const [{ log }] = await tx.q<{ log: { rows: { action: string; staff_name: string }[] } }>(
        "select public.admin_audit_log(1, $1) as log",
        [STAFF_F],
      );
      expect(log.rows.map((x) => x.staff_name)).toContain("Staff Factor");
    });
  });

  it("remove: a reason is needed; nobody removes themselves (AD011); asked again it only ends the sessions (the ban's retry)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerNow());
      expect(await tx.code("select public.team_remove($1, 'short')", [STAFF_N])).toBe("22023");
      expect(await tx.code("select public.team_remove($1, $2)", [OWNER, REASON])).toBe("AD011");
      expect(await tx.code("select public.team_remove($1, $2)", [STRANGER, REASON])).toBe("P0002");
      expect(await tx.q("select public.team_remove($1, $2) as r", [FORMER, REASON])).toEqual([
        { r: { removed: false, sessions: 1 } },
      ]);
      expect(await newRows(tx)).toEqual([]);
    });
  });

  it("the ban's answer is logged by the owner who asked, with a short code when it failed", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(as(OWNER, "aal2"));
      await tx.q("select public.team_log_sign_in($1, true, true)", [FORMER]);
      await tx.q("select public.team_log_sign_in($1, true, false, 'auth:500')", [FORMER]);
      await tx.q("select public.team_log_sign_in($1, false, true, 'ignored')", [FORMER]);
      expect(await tx.code("select public.team_log_sign_in($1, true, false, 'an email@example.test')", [FORMER])).toBe(
        "22023",
      );
      expect(await tx.code("select public.team_log_sign_in($1, true, true)", [STRANGER])).toBe("P0002");
      expect(await newRows(tx)).toEqual([
        { user_id: OWNER, action: "sign_in_blocked", detail: { person: FORMER, ok: true } },
        { user_id: OWNER, action: "sign_in_blocked", detail: { person: FORMER, ok: false, code: "auth:500" } },
        { user_id: OWNER, action: "sign_in_unblocked", detail: { person: FORMER, ok: true } },
      ]);
    });
  });

  it("an invitation nobody accepted can be sent again and withdrawn; an accepted one cannot (AD012)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q("update auth.users set email_confirmed_at = null, last_sign_in_at = null where id = $1", [STAFF_U]);
      await tx.as(ownerNow());
      expect(await tx.q("select public.team_resend_invite($1) as e", [STAFF_U])).toEqual([
        { e: "staff.u@example.test" },
      ]);
      expect(await tx.code("select public.team_resend_invite($1)", [STAFF_F])).toBe("AD012");
      expect(await tx.code("select public.team_withdraw_invite($1)", [STAFF_F])).toBe("AD012");
      expect(await tx.code("select public.team_resend_invite($1)", [FORMER])).toBe("P0002");
      expect(await tx.q("select public.team_withdraw_invite($1) as r", [STAFF_U])).toEqual([
        { r: { removed: true, sessions: 1 } },
      ]);
      expect(await tx.code("select public.team_withdraw_invite($1)", [STAFF_U])).toBe("P0002");
      expect(await newRows(tx)).toEqual([
        {
          user_id: OWNER,
          action: "member_invited",
          detail: { person: STAFF_U, email: "staff.u@example.test", role: "staff", resend: true },
        },
        { user_id: OWNER, action: "member_removed", detail: { person: STAFF_U, role: "staff", withdrawn: true } },
      ]);
      // Invited again later: the same account comes back (a restore), never a second one.
      await tx.as(ownerNow());
      const [{ r }] = await tx.q<{ r: object }>(
        "select public.team_begin_invite('staff.u@example.test', 'U', 'staff') as r",
      );
      expect(r).toEqual({ mode: "restore", user_id: STAFF_U });
      expect(await tx.q("select public.team_restore($1, 'staff') as r", [STAFF_U])).toEqual([
        { r: { restored: true, email: "staff.u@example.test", accepted: false } },
      ]);
    });
  });

  it("reset an authenticator: every factor and session go, logged as mfa_reset (and mfa_removed by the Auth trigger)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerNow());
      expect(await tx.q("select public.team_reset_mfa($1) as n", [STAFF_F])).toEqual([{ n: 1 }]);
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          `select (select count(*)::int from auth.mfa_factors where user_id = $1) as factors,
                  (select count(*)::int from auth.sessions where user_id = $1) as sessions`,
          [STAFF_F],
        ),
      ).toEqual([{ factors: 0, sessions: 0 }]);
      const rows = await newRows(tx);
      const triggers = (await tx.q("select 1 from pg_trigger where tgname = 'audit_mfa_change' and not tgisinternal"))
        .length;
      expect(rows.map((r) => r.action)).toEqual(triggers ? ["mfa_removed", "mfa_reset"] : ["mfa_reset"]);
      expect(rows.at(-1)).toEqual({ user_id: OWNER, action: "mfa_reset", detail: { person: STAFF_F, factors: 1 } });
      if (triggers) expect(rows[0]).toMatchObject({ user_id: STAFF_F, detail: { by: OWNER } });
      // Their next request: refused; at the next sign-in they set up a new authenticator.
      await tx.as(as(STAFF_F, "aal2"));
      expect(await tx.code("select public.admin_leads()")).toBe("42501");
      await tx.as(ownerNow());
      expect(await tx.code("select public.team_reset_mfa($1)", [FORMER])).toBe("P0002");
    });
  });

  it("the last owner with an authenticator keeps it: their own reset, or another owner's when theirs is the last, is refused", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      // OWNER and OWNER2 have authenticators; OWNER_N has none.
      await tx.as(ownerNow());
      expect(await tx.q("select public.team_reset_mfa($1) as n", [OWNER2])).toEqual([{ n: 1 }]);
      // Now OWNER is the only owner with one: nobody can reset it from the screen.
      expect(await tx.code("select public.team_reset_mfa($1)", [OWNER])).toBe("23514");
      await tx.as({ role: "postgres" });
      expect(await tx.q("select count(*)::int as n from auth.mfa_factors where user_id = $1", [OWNER])).toEqual([
        { n: 1 },
      ]);
      expect((await newRows(tx)).filter((r) => r.action === "mfa_reset").length).toBe(1);
    });
  });
});

describe(`point 3: the migration's rights in the auth schema (${ENGINE})`, () => {
  const migration = fs.readFileSync(
    path.join(process.cwd(), "supabase/migrations/20261211120000_admin_v2_team_settings.sql"),
    "utf8",
  );
  const check = migration.slice(migration.indexOf("-- check:begin"), migration.indexOf("-- check:end"));

  it("the check comes before every change in the file", () => {
    const first = migration.search(/^(alter|create|insert|grant|revoke|drop|update|delete)\b/im);
    expect(check.length).toBeGreaterThan(100);
    expect(migration.indexOf("-- check:end")).toBeLessThan(first);
  });

  it("run by a role without those rights, it stops with a clear message, so the push changes nothing", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      await tx.q(check); // postgres (here and with `supabase db push`) has them
      await tx.q("set local role authenticated");
      let message = "";
      let code = "";
      try {
        await tx.q(check);
      } catch (err) {
        message = String((err as Error).message);
        code = String((err as { code?: string }).code);
      }
      expect(code).toBe("42501");
      expect(message).toMatch(
        /^Stage 5 \(team and settings\) stopped before changing anything: the role authenticated lacks /,
      );
      expect(message).toContain("delete on auth.sessions");
    });
  });

  it("the auth-schema helpers are postgres-owned, security definer, in private, and no API role can run them", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const rows = await tx.q<{ f: string; owner: string; secdef: boolean; api: boolean }>(
        `select p.proname as f, pg_get_userbyid(p.proowner) as owner, p.prosecdef as secdef,
                has_function_privilege('authenticated', p.oid, 'execute')
                  or has_function_privilege('anon', p.oid, 'execute')
                  or has_function_privilege('service_role', p.oid, 'execute') as api
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'private'
           and p.proname in ('my_factor', 'team_facts', 'account_of_email', 'account_facts', 'has_factor',
                             'end_sessions', 'reset_factors', 'mfa_policy')
         order by 1`,
      );
      expect(rows.map((r) => r.f)).toEqual([
        "account_facts",
        "account_of_email",
        "end_sessions",
        "has_factor",
        "mfa_policy",
        "my_factor",
        "reset_factors",
        "team_facts",
      ]);
      for (const r of rows) expect(r, r.f).toMatchObject({ owner: "postgres", secdef: true, api: false });
    });
  });

  it("each helper that reads another person's account or ends sessions checks the owner itself", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q("grant usage on schema private to firm_admin");
      // As firm_admin, with a staff member's token: every helper refuses.
      await tx.as(as(STAFF_F, "aal2", nowS()));
      await tx.q("set local role firm_admin");
      for (const sql of [
        "select * from private.team_facts()",
        "select * from private.account_of_email('owner@example.test')",
        "select * from private.account_facts($1)",
        "select private.has_factor($1)",
        "select private.end_sessions($1)",
        "select private.reset_factors($1)",
      ]) {
        expect(await tx.code(sql, sql.includes("$1") ? [OWNER] : []), sql).toBe("42501");
      }
    });
  });
});
