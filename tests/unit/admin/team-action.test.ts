import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/*
 * The team changes (docs/admin-v2-plan.md D, C8): the order of the steps, and that the
 * secret key's calls (src/lib/team/auth-admin.ts, a stand-in here) come only after the
 * database said yes, and only for an owner. Every call is written to `calls` in order.
 */

const calls: string[] = [];
const mfa = { listFactors: vi.fn(), challengeAndVerify: vi.fn() };
const rpc = vi.fn();
const owner = {
  supabase: { rpc, auth: { mfa } },
  userId: crypto.randomUUID(),
  role: "owner",
  aal: "aal2",
  hasFactor: true,
  policy: "required",
};
const staffOrNull = vi.fn();
vi.mock("@/lib/admin/guard", () => ({ staffOrNull: () => staffOrNull() }));

const requestHeaders = new Map<string, string>();
vi.mock("next/headers", () => ({ headers: async () => ({ get: (k: string) => requestHeaders.get(k) ?? null }) }));

class Redirected extends Error {
  constructor(readonly to: string) {
    super(to);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirected(to);
  },
}));

const auth = {
  // The address is checked through the mock's calls (toHaveBeenCalledWith), not read here.
  inviteUser: vi.fn(async (email: string) => ({ ok: email.length > 0, userId: NEW }) as const),
  banUser: vi.fn(async (id: string) => ({ ok: true, userId: id }) as const),
  unbanUser: vi.fn(async (id: string) => ({ ok: true, userId: id }) as const),
};
vi.mock("@/lib/team/auth-admin", () => ({
  inviteUser: (e: string) => (calls.push("auth:invite"), auth.inviteUser(e)),
  banUser: (id: string) => (calls.push("auth:ban"), auth.banUser(id)),
  unbanUser: (id: string) => (calls.push("auth:unban"), auth.unbanUser(id)),
}));

const { teamAction } = await import("@/actions/team");

const NEW = crypto.randomUUID();
const PERSON = crypto.randomUUID();
const REASON = "Left the firm at the end of March.";
const answers = new Map<string, { data?: unknown; error?: { code: string } }>();
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return f;
};
async function run(fields: Record<string, string>) {
  try {
    return { state: await teamAction({ n: 1 }, form(fields)) };
  } catch (e) {
    if (e instanceof Redirected) return { to: e.to };
    throw e;
  }
}
const invite = { op: "invite", email: " New.Person@Example.test ", name: " New Person ", role: "staff" };

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  answers.clear();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  requestHeaders.clear();
  requestHeaders.set("sec-fetch-site", "same-origin");
  requestHeaders.set("origin", "https://admin.example.test");
  requestHeaders.set("host", "admin.example.test");
  staffOrNull.mockResolvedValue(owner);
  rpc.mockImplementation(async (fn: string) => {
    calls.push(`db:${fn}`);
    return { data: null, error: null, ...answers.get(fn) };
  });
  mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: "factor" }] }, error: null });
  mfa.challengeAndVerify.mockImplementation(async () => (calls.push("auth:code"), { data: {}, error: null }));
});

describe("every team change: origin, owner, fields, code, then the database, then Auth", () => {
  it("a request from another site, or without the browser's headers, is refused before anything else", async () => {
    for (const [k, v] of [
      ["sec-fetch-site", "cross-site"],
      ["origin", "https://evil.example.test"],
    ]) {
      requestHeaders.set(k, v);
      expect(await run(invite)).toEqual({ state: { error: "refused", n: 2 } });
      requestHeaders.set("sec-fetch-site", "same-origin");
      requestHeaders.set("origin", "https://admin.example.test");
    }
    requestHeaders.delete("origin");
    expect(await run(invite)).toEqual({ state: { error: "refused", n: 2 } });
    expect(staffOrNull).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it("signed out: the sign-in page; staff: refused; the database and Auth are never reached", async () => {
    staffOrNull.mockResolvedValueOnce(null);
    expect(await run(invite)).toEqual({ to: "/admin/login?notice=timed-out" });
    staffOrNull.mockResolvedValueOnce({ ...owner, role: "staff" });
    expect(await run(invite)).toEqual({ state: { error: "refused", n: 2 } });
    staffOrNull.mockResolvedValueOnce({ ...owner, role: "staff", aal: "aal1", hasFactor: false, policy: "optional" });
    expect(await run({ op: "remove", user: PERSON, reason: REASON })).toEqual({ state: { error: "refused", n: 2 } });
    expect(calls).toEqual([]);
  });

  it("the fields: an email, a name of 1 to 100, a role, a real id, a reason; before the code", async () => {
    for (const [bad, error] of [
      [{ ...invite, email: "not-an-email" }, "email"],
      [{ ...invite, email: `${"x".repeat(250)}@example.test` }, "email"],
      [{ ...invite, name: "   " }, "name"],
      [{ ...invite, name: "x".repeat(101) }, "name"],
      [{ ...invite, role: "admin" }, "invalid"],
      [{ op: "role", user: "not-an-id", role: "staff" }, "invalid"],
      [{ op: "remove", user: PERSON, reason: "short" }, "reason"],
      [{ op: "drop", user: PERSON }, "invalid"],
    ] as const) {
      expect(await run({ ...bad, code: "123456" }), JSON.stringify(bad)).toEqual({ state: { error, n: 2 } });
    }
    expect(calls).toEqual([]);
  });

  it("invite: the database step (logged) before the email; the new account's rows after it", async () => {
    answers.set("team_begin_invite", { data: { mode: "invite", user_id: null, accepted: false } });
    expect(await run(invite)).toEqual({ to: "/admin/team?done=invited" });
    expect(calls).toEqual(["db:team_begin_invite", "auth:invite", "db:team_add_member"]);
    expect(rpc).toHaveBeenCalledWith("team_begin_invite", {
      p_email: "new.person@example.test",
      p_name: "New Person",
      p_role: "staff",
    });
    expect(auth.inviteUser).toHaveBeenCalledWith("new.person@example.test");
    expect(rpc).toHaveBeenCalledWith("team_add_member", {
      p_user: NEW,
      p_email: "new.person@example.test",
      p_name: "New Person",
      p_role: "staff",
    });
  });

  it("the database refuses: the key is never used (a current member, a staff caller, an old code)", async () => {
    for (const [code, error] of [
      ["AD010", "already_member"],
      ["42501", "refused"],
      ["AD001", "code_needed"],
      ["22023", "invalid"],
    ] as const) {
      calls.length = 0;
      answers.set("team_begin_invite", { error: { code } });
      expect(await run(invite)).toEqual({ state: { error, n: 2 } });
      expect(calls).toEqual(["db:team_begin_invite"]);
    }
    expect(auth.inviteUser).not.toHaveBeenCalled();
  });

  it("a former member's address: the same account comes back (restore), no new account, no new invitation", async () => {
    answers.set("team_begin_invite", { data: { mode: "restore", user_id: PERSON } });
    answers.set("team_restore", { data: { restored: true, accepted: true } });
    expect(await run(invite)).toEqual({ to: "/admin/team?done=restored" });
    expect(calls).toEqual(["db:team_begin_invite", "db:team_restore", "auth:unban", "db:team_log_sign_in"]);
    expect(auth.inviteUser).not.toHaveBeenCalled();
  });

  it("an account that accepted before (never a person): added with its password; no email", async () => {
    answers.set("team_begin_invite", { data: { mode: "invite", user_id: PERSON, accepted: true } });
    expect(await run(invite)).toEqual({ to: "/admin/team?done=added" });
    expect(calls).toEqual(["db:team_begin_invite", "db:team_add_member"]);
  });

  it("the email fails: the dialog says so (the attempt is in the log); nothing is added", async () => {
    answers.set("team_begin_invite", { data: { mode: "invite", user_id: null, accepted: false } });
    auth.inviteUser.mockResolvedValueOnce({ ok: false, code: "auth:429" } as never);
    expect(await run(invite)).toEqual({ state: { error: "invite_failed", n: 2 } });
    expect(calls).toEqual(["db:team_begin_invite", "auth:invite"]);
    // The log line has the code only, never the address.
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toMatch(/example\.test/i);
  });

  it("remove: access ends at the database step, then the block, then its answer in the log", async () => {
    expect(await run({ op: "remove", user: PERSON, reason: REASON })).toEqual({ to: "/admin/team?done=removed" });
    expect(calls).toEqual(["db:team_remove", "auth:ban", "db:team_log_sign_in"]);
    expect(rpc).toHaveBeenCalledWith("team_remove", { p_user: PERSON, p_reason: REASON });
    expect(rpc).toHaveBeenCalledWith("team_log_sign_in", {
      p_user: PERSON,
      p_blocked: true,
      p_ok: true,
      p_code: undefined,
    });
  });

  it("a failed block is shown and logged with its code; the removal stands", async () => {
    auth.banUser.mockResolvedValueOnce({ ok: false, code: "auth:500" } as never);
    expect(await run({ op: "remove", user: PERSON, reason: REASON })).toEqual({
      to: "/admin/team?done=removed_not_blocked",
    });
    expect(rpc).toHaveBeenCalledWith("team_log_sign_in", {
      p_user: PERSON,
      p_blocked: true,
      p_ok: false,
      p_code: "auth:500",
    });
  });

  it("the database refuses a removal (yourself, someone unknown): no block", async () => {
    for (const [code, error] of [
      ["AD011", "self"],
      ["P0002", "missing"],
    ] as const) {
      calls.length = 0;
      answers.set("team_remove", { error: { code } });
      expect(await run({ op: "remove", user: PERSON, reason: REASON })).toEqual({ state: { error, n: 2 } });
      expect(calls).toEqual(["db:team_remove"]);
    }
  });

  it("the last owner: refused; two owners at the same moment: refused, try again", async () => {
    answers.set("team_set_role", { error: { code: "23514" } });
    expect(await run({ op: "role", user: PERSON, role: "staff" })).toEqual({ state: { error: "last_owner", n: 2 } });
    answers.set("team_set_role", { error: { code: "40P01" } });
    expect(await run({ op: "role", user: PERSON, role: "staff" })).toEqual({ state: { error: "try_again", n: 2 } });
    answers.set("team_reset_mfa", { error: { code: "23514" } });
    expect(await run({ op: "reset", user: PERSON })).toEqual({ state: { error: "last_owner", n: 2 } });
  });

  it("withdraw, resend, restore and reset: each its database step first", async () => {
    expect(await run({ op: "withdraw", user: PERSON })).toEqual({ to: "/admin/team?done=withdrawn" });
    expect(calls).toEqual(["db:team_withdraw_invite", "auth:ban", "db:team_log_sign_in"]);
    calls.length = 0;
    answers.set("team_resend_invite", { data: "new.person@example.test" });
    expect(await run({ op: "resend", user: PERSON })).toEqual({ to: "/admin/team?done=resent" });
    expect(calls).toEqual(["db:team_resend_invite", "auth:invite"]);
    calls.length = 0;
    answers.set("team_restore", { data: { restored: true, accepted: false } });
    expect(await run({ op: "restore", user: PERSON, role: "staff" })).toEqual({
      to: "/admin/team?done=restored_invited",
    });
    expect(calls).toEqual([
      "db:team_restore",
      "auth:unban",
      "db:team_log_sign_in",
      "db:team_resend_invite",
      "auth:invite",
    ]);
    calls.length = 0;
    expect(await run({ op: "reset", user: PERSON })).toEqual({ to: "/admin/team?done=reset" });
    expect(calls).toEqual(["db:team_reset_mfa"]);
  });

  it("a code typed: checked with Auth before the database step; a wrong one stops everything", async () => {
    answers.set("team_begin_invite", { data: { mode: "invite", user_id: null, accepted: false } });
    await run({ ...invite, code: "123 456" });
    expect(calls.slice(0, 2)).toEqual(["auth:code", "db:team_begin_invite"]);
    calls.length = 0;
    mfa.challengeAndVerify.mockResolvedValueOnce({ data: null, error: { code: "mfa_verification_failed" } });
    expect(await run({ ...invite, code: "000000" })).toEqual({ state: { error: "code_wrong", n: 2 } });
    expect(calls).toEqual([]);
  });
});
