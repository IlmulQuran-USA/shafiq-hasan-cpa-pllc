import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/*
 * The Settings page's changes (docs/admin-v2-plan.md C10, E2; E3 cases 12 to 14, the
 * app's side; the database's side is in tests/db/team-settings.test.ts).
 */

const mfa = {
  listFactors: vi.fn(),
  challengeAndVerify: vi.fn(),
  unenroll: vi.fn(),
};
const auth = { mfa, updateUser: vi.fn() };
const rpc = vi.fn();
const base = {
  supabase: { rpc, auth },
  userId: crypto.randomUUID(),
  aal: "aal2",
  hasFactor: true,
};
const staffMember = { ...base, role: "staff", policy: "optional" };
const owner = { ...base, role: "owner", policy: "required" };
const staffOrNull = vi.fn();
vi.mock("@/lib/admin/guard", () => ({ staffOrNull: () => staffOrNull() }));
const requestHeaders = new Map<string, string>();
const setCookie = vi.fn();
vi.mock("next/headers", () => ({
  headers: async () => ({ get: (k: string) => requestHeaders.get(k) ?? null }),
  cookies: async () => ({ set: setCookie }),
}));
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

const {
  authenticatorOffAction,
  passwordAction,
  policyAction,
  remindLaterAction,
  retentionAction,
} = await import("@/actions/settings");

type Action = (prev: { n: number } | null, form: FormData) => Promise<unknown>;
async function run(action: Action, fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  try {
    return { state: await action({ n: 1 }, f) };
  } catch (e) {
    if (e instanceof Redirected) return { to: e.to };
    throw e;
  }
}
/** A new password for the form: made at run time, long enough; Supabase judges its strength. */
const PASSWORD = `Pw-${crypto.randomUUID()}`;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  requestHeaders.clear();
  requestHeaders.set("sec-fetch-site", "same-origin");
  requestHeaders.set("origin", "https://admin.example.test");
  requestHeaders.set("host", "admin.example.test");
  staffOrNull.mockResolvedValue(staffMember);
  mfa.listFactors.mockResolvedValue({
    data: { totp: [{ id: "factor" }] },
    error: null,
  });
  mfa.challengeAndVerify.mockResolvedValue({ data: {}, error: null });
  mfa.unenroll.mockResolvedValue({ data: {}, error: null });
  auth.updateUser.mockResolvedValue({ data: {}, error: null });
  rpc.mockResolvedValue({ data: "optional", error: null });
});

describe("own authenticator off (7.2; E3 case 12)", () => {
  it("staff, policy Optional, a right code: checked first, then removed", async () => {
    expect(await run(authenticatorOffAction, { code: "123456" })).toEqual({
      to: "/admin/settings?done=mfa_off",
    });
    expect(mfa.challengeAndVerify).toHaveBeenCalledWith({
      factorId: "factor",
      code: "123456",
    });
    expect(mfa.unenroll).toHaveBeenCalledWith({ factorId: "factor" });
    expect(mfa.challengeAndVerify.mock.invocationCallOrder[0]).toBeLessThan(
      mfa.unenroll.mock.invocationCallOrder[0],
    );
  });

  it("12. no code, or a wrong one: refused, and the authenticator stays", async () => {
    expect(await run(authenticatorOffAction, {})).toEqual({
      state: { error: "code_format", n: 2 },
    });
    mfa.challengeAndVerify.mockResolvedValueOnce({
      data: null,
      error: { code: "mfa_verification_failed" },
    });
    expect(await run(authenticatorOffAction, { code: "000000" })).toEqual({
      state: { error: "code_wrong", n: 2 },
    });
    expect(mfa.unenroll).not.toHaveBeenCalled();
  });

  it("an owner, or staff under Required, or someone without one: refused before any code", async () => {
    for (const who of [
      owner,
      { ...staffMember, policy: "required" },
      { ...staffMember, hasFactor: false },
    ]) {
      staffOrNull.mockResolvedValueOnce(who);
      expect(await run(authenticatorOffAction, { code: "123456" })).toEqual({
        state: { error: "refused", n: 2 },
      });
    }
    expect(mfa.challengeAndVerify).not.toHaveBeenCalled();
    expect(mfa.unenroll).not.toHaveBeenCalled();
  });
});

describe("change the password (7.1)", () => {
  it("a current code first, then the new password", async () => {
    expect(
      await run(passwordAction, {
        password: PASSWORD,
        repeat: PASSWORD,
        code: "123456",
      }),
    ).toEqual({
      to: "/admin/settings?done=password",
    });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: PASSWORD });
    expect(mfa.challengeAndVerify.mock.invocationCallOrder[0]).toBeLessThan(
      auth.updateUser.mock.invocationCallOrder[0],
    );
  });

  it("the password's rules before the code; no code: refused", async () => {
    expect(
      await run(passwordAction, {
        password: "short",
        repeat: "short",
        code: "123456",
      }),
    ).toEqual({
      state: { error: "password_short", n: 2 },
    });
    expect(
      await run(passwordAction, {
        password: PASSWORD,
        repeat: `${PASSWORD}x`,
        code: "123456",
      }),
    ).toEqual({
      state: { error: "password_mismatch", n: 2 },
    });
    expect(
      await run(passwordAction, {
        password: "x".repeat(73),
        repeat: "x".repeat(73),
        code: "1",
      }),
    ).toEqual({
      state: { error: "password_long", n: 2 },
    });
    expect(mfa.challengeAndVerify).not.toHaveBeenCalled();
    expect(
      await run(passwordAction, { password: PASSWORD, repeat: PASSWORD }),
    ).toEqual({
      state: { error: "code_format", n: 2 },
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("without an authenticator there is no code to prove it: refused (the page points to the reset email)", async () => {
    staffOrNull.mockResolvedValueOnce({
      ...staffMember,
      aal: "aal1",
      hasFactor: false,
    });
    expect(
      await run(passwordAction, {
        password: PASSWORD,
        repeat: PASSWORD,
        code: "123456",
      }),
    ).toEqual({
      state: { error: "refused", n: 2 },
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("Auth's answers: a weak or the same password, in the form's words", async () => {
    auth.updateUser.mockResolvedValueOnce({
      data: null,
      error: { code: "weak_password" },
    });
    expect(
      await run(passwordAction, {
        password: PASSWORD,
        repeat: PASSWORD,
        code: "123456",
      }),
    ).toEqual({
      state: { error: "password_weak", n: 2 },
    });
    auth.updateUser.mockResolvedValueOnce({
      data: null,
      error: { code: "same_password" },
    });
    expect(
      await run(passwordAction, {
        password: PASSWORD,
        repeat: PASSWORD,
        code: "123456",
      }),
    ).toEqual({
      state: { error: "password_same", n: 2 },
    });
  });
});

describe("the firm's MFA policy (7.3 to 7.5; E3 cases 13 and 14)", () => {
  it("an owner with the warning ticked: the database changes it (and logs it)", async () => {
    staffOrNull.mockResolvedValue(owner);
    expect(
      await run(policyAction, { policy: "optional", acknowledged: "on" }),
    ).toEqual({
      to: "/admin/settings?done=policy",
    });
    expect(rpc).toHaveBeenCalledWith("settings_set_mfa_policy", {
      p_policy: "optional",
      p_acknowledged: true,
    });
  });

  it("13. the warning not ticked: refused, the database is not asked (it would refuse too: AD013)", async () => {
    staffOrNull.mockResolvedValue(owner);
    expect(await run(policyAction, { policy: "optional" })).toEqual({
      state: { error: "acknowledge", n: 2 },
    });
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValueOnce({ data: null, error: { code: "AD013" } });
    expect(
      await run(policyAction, { policy: "optional", acknowledged: "on" }),
    ).toEqual({
      state: { error: "acknowledge", n: 2 },
    });
  });

  it("14. staff: refused (and the database answers 42501 to anyone but an owner)", async () => {
    expect(
      await run(policyAction, { policy: "optional", acknowledged: "on" }),
    ).toEqual({
      state: { error: "refused", n: 2 },
    });
    expect(rpc).not.toHaveBeenCalled();
    staffOrNull.mockResolvedValue(owner);
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501" } });
    expect(
      await run(policyAction, { policy: "optional", acknowledged: "on" }),
    ).toEqual({
      state: { error: "refused", n: 2 },
    });
  });

  it("a value other than required or optional: refused", async () => {
    staffOrNull.mockResolvedValue(owner);
    expect(
      await run(policyAction, { policy: "off", acknowledged: "on" }),
    ).toEqual({
      state: { error: "invalid", n: 2 },
    });
  });

  it("from another site: refused before anything", async () => {
    requestHeaders.set("sec-fetch-site", "cross-site");
    for (const action of [
      policyAction,
      passwordAction,
      authenticatorOffAction,
    ]) {
      expect(
        await run(action, { policy: "optional", acknowledged: "on" }),
      ).toEqual({
        state: { error: "refused", n: 2 },
      });
    }
    expect(staffOrNull).not.toHaveBeenCalled();
  });
});

describe('the reminder\'s "Remind me next week" (L11)', () => {
  it("a signed-in person: a 7-day cookie of the admin only (HttpOnly, Secure, Strict, path /admin)", async () => {
    await remindLaterAction();
    expect(setCookie).toHaveBeenCalledWith("adm-mfa-later", "1", {
      path: "/admin",
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60,
    });
  });

  it("from another site, or signed out: no cookie", async () => {
    requestHeaders.set("sec-fetch-site", "cross-site");
    await remindLaterAction();
    requestHeaders.set("sec-fetch-site", "same-origin");
    staffOrNull.mockResolvedValueOnce(null);
    await expect(remindLaterAction()).rejects.toThrow(Redirected);
    expect(setCookie).not.toHaveBeenCalled();
  });
});

describe("the retention rule (After v2, P4; the database's side is in tests/db/retention.test.ts)", () => {
  it("an owner: off, 12, 24 or 36 months to the database as null or a number, then the saved message", async () => {
    staffOrNull.mockResolvedValue(owner);
    for (const [months, value] of [
      ["12", 12],
      ["24", 24],
      ["36", 36],
      ["off", null],
    ] as const) {
      rpc.mockClear();
      expect(await run(retentionAction, { months })).toEqual({
        to: "/admin/settings?done=retention#adm-retention",
      });
      expect(rpc).toHaveBeenCalledWith("settings_set_retention", {
        p_months: value,
      });
    }
  });

  it("a value that is not one of the four: refused, the database is not asked", async () => {
    staffOrNull.mockResolvedValue(owner);
    for (const months of ["", "6", "13", "48", "12 ", "null"]) {
      expect(await run(retentionAction, { months }), months).toEqual({
        state: { error: "invalid", n: 2 },
      });
    }
    expect(await run(retentionAction, {})).toEqual({
      state: { error: "invalid", n: 2 },
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("an old code: the database answers AD001 and the form asks for one; a code typed is checked first", async () => {
    staffOrNull.mockResolvedValue(owner);
    rpc.mockResolvedValueOnce({ data: null, error: { code: "AD001" } });
    expect(await run(retentionAction, { months: "12" })).toEqual({
      state: { error: "code_needed", n: 2 },
    });
    expect(
      await run(retentionAction, { months: "12", code: "123456" }),
    ).toEqual({
      to: "/admin/settings?done=retention#adm-retention",
    });
    expect(mfa.challengeAndVerify).toHaveBeenCalledWith({
      factorId: "factor",
      code: "123456",
    });
    expect(mfa.challengeAndVerify.mock.invocationCallOrder[0]).toBeLessThan(
      rpc.mock.invocationCallOrder.at(-1)!,
    );
  });

  it("staff, an owner without the second factor, another site: refused, the database is not asked", async () => {
    expect(await run(retentionAction, { months: "12" })).toEqual({
      state: { error: "refused", n: 2 },
    });
    staffOrNull.mockResolvedValue({ ...owner, aal: "aal1" });
    expect(await run(retentionAction, { months: "12" })).toEqual({
      state: { error: "refused", n: 2 },
    });
    staffOrNull.mockResolvedValue(owner);
    requestHeaders.set("sec-fetch-site", "cross-site");
    expect(await run(retentionAction, { months: "12" })).toEqual({
      state: { error: "refused", n: 2 },
    });
    expect(rpc).not.toHaveBeenCalled();
  });
});
