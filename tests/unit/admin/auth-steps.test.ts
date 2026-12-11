import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const auth = {
  getClaims: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(async () => ({ error: null })),
  resetPasswordForEmail: vi.fn(),
  verifyOtp: vi.fn(),
  updateUser: vi.fn(),
  mfa: { listFactors: vi.fn(), challengeAndVerify: vi.fn() },
};
const client = { auth, rpc: vi.fn() };
const adminSupabase = vi.fn(async () => client);
vi.mock("@/lib/supabase/admin-server", () => ({ adminSupabase: () => adminSupabase() }));
const A = await import("@/lib/admin/auth-steps");
const { authProblem } = await import("@/lib/admin/auth-errors");

const USER = crypto.randomUUID();
// Made-up values for the password fields.
const OK_PHRASE = "Long-enough-1!";
const WEAK_PHRASE = "aaaaaaaaaaaa";
const LOGGED_PHRASE = "hunter2-phrase";
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const err = (code: string, status = 400) => ({ error: { code, status, name: "AuthApiError" } });
const signedIn = () => [{ method: "password", timestamp: Math.floor(Date.now() / 1000) - 60 }];
const claims = (aal: string | null) => ({
  data: aal ? { claims: { sub: USER, aal, amr: signedIn() } } : null,
  error: null,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  auth.mfa.listFactors.mockResolvedValue({ data: { all: [], totp: [{ id: "f1" }] }, error: null });
});

// admin_me's answer for a member (Stage 5: with the authenticator and the firm's rule).
const STAFF_ONE = { allowed: true, role: "staff", name: "Staff One", has_factor: true, policy: "required" };

describe("sign-in with email and password", () => {
  it("empty fields are named; nothing is sent", async () => {
    expect(await A.signInStep(null, form({ email: "", password: "x" }))).toMatchObject({
      error: "email",
      field: "email",
    });
    expect(await A.signInStep(null, form({ email: "a@b.test", password: "" }))).toMatchObject({
      error: "password",
      field: "password",
    });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("a wrong email, a wrong password, an unconfirmed or blocked account: the same answer", async () => {
    for (const code of ["invalid_credentials", "user_not_found", "email_not_confirmed", "user_banned"]) {
      auth.signInWithPassword.mockResolvedValueOnce(err(code));
      expect(await A.signInStep(null, form({ email: "a@b.test", password: "pw" }))).toMatchObject({ error: "invalid" });
    }
  });

  it("too many attempts, a failed security check, an outage", async () => {
    auth.signInWithPassword.mockResolvedValueOnce(err("over_request_rate_limit", 429));
    expect(await A.signInStep(null, form({ email: "a@b.test", password: "pw" }))).toMatchObject({
      error: "rate_limited",
    });
    auth.signInWithPassword.mockResolvedValueOnce(err("captcha_failed"));
    expect(await A.signInStep(null, form({ email: "a@b.test", password: "pw" }))).toMatchObject({ error: "captcha" });
    auth.signInWithPassword.mockResolvedValueOnce(err("unexpected_failure", 500));
    expect(await A.signInStep(null, form({ email: "a@b.test", password: "pw" }))).toMatchObject({
      error: "unavailable",
    });
  });

  it("success goes to the next step; the Turnstile token goes to Supabase", async () => {
    auth.signInWithPassword.mockResolvedValueOnce({ error: null });
    expect(await A.signInStep(null, form({ email: " a@b.test ", password: "pw", captcha: "tok" }))).toMatchObject({
      go: "/admin/login",
    });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "a@b.test",
      password: "pw",
      options: { captchaToken: "tok" },
    });
  });

  it("logs carry the error code only", async () => {
    auth.signInWithPassword.mockResolvedValueOnce(err("unexpected_failure", 500));
    await A.signInStep(null, form({ email: "secret.person@b.test", password: LOGGED_PHRASE }));
    const logged = JSON.stringify((console.warn as unknown as { mock: { calls: unknown[] } }).mock.calls);
    expect(logged).toContain("unexpected_failure");
    expect(logged).not.toContain("secret.person");
    expect(logged).not.toContain("hunter2");
  });
});

describe("the second factor", () => {
  it("not six digits: asked again, nothing sent", async () => {
    for (const code of ["", "12345", "abcdef", "1234567"]) {
      expect(await A.verifyCodeStep(null, form({ code }))).toMatchObject({ error: "format", field: "code" });
    }
    expect(auth.mfa.challengeAndVerify).not.toHaveBeenCalled();
  });

  it("no session any more: back to the password with a notice", async () => {
    auth.getClaims.mockResolvedValueOnce(claims(null));
    expect(await A.verifyCodeStep(null, form({ code: "123456" }))).toMatchObject({
      go: "/admin/login?notice=timed-out",
    });
  });

  it("a wrong or old code: the same message; an expired challenge is never shown", async () => {
    auth.getClaims.mockResolvedValue(claims("aal1"));
    auth.mfa.challengeAndVerify.mockResolvedValueOnce(err("mfa_verification_failed", 422));
    expect(await A.verifyCodeStep(null, form({ code: "123 456" }))).toMatchObject({ error: "wrong", field: "code" });
    expect(auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: "f1", code: "123456" });
    auth.mfa.challengeAndVerify.mockResolvedValueOnce(err("mfa_challenge_expired", 422));
    expect(await A.verifyCodeStep(null, form({ code: "123456" }))).toMatchObject({ error: "wrong" });
    auth.mfa.challengeAndVerify.mockResolvedValueOnce(err("over_request_rate_limit", 429));
    expect(await A.verifyCodeStep(null, form({ code: "123456" }))).toMatchObject({ error: "rate_limited" });
  });

  it("right code: staff go to the leads (or back to set-password); anyone else is signed out", async () => {
    auth.getClaims.mockResolvedValueOnce(claims("aal1")).mockResolvedValueOnce(claims("aal2"));
    auth.mfa.challengeAndVerify.mockResolvedValueOnce({ error: null });
    client.rpc.mockResolvedValueOnce({ data: STAFF_ONE, error: null });
    expect(await A.verifyCodeStep(null, form({ code: "123456" }))).toMatchObject({ go: "/admin" });

    auth.getClaims.mockResolvedValueOnce(claims("aal1")).mockResolvedValueOnce(claims("aal2"));
    auth.mfa.challengeAndVerify.mockResolvedValueOnce({ error: null });
    client.rpc.mockResolvedValueOnce({ data: STAFF_ONE, error: null });
    expect(await A.verifyCodeStep(null, form({ code: "123456", next: "set-password" }))).toMatchObject({
      go: "/admin/set-password",
    });

    auth.getClaims.mockResolvedValueOnce(claims("aal1")).mockResolvedValueOnce(claims("aal2"));
    auth.mfa.challengeAndVerify.mockResolvedValueOnce({ error: null });
    client.rpc.mockResolvedValueOnce({ data: { allowed: false }, error: null });
    expect(await A.verifyCodeStep(null, form({ code: "123456" }))).toMatchObject({
      go: "/admin/login?notice=no-access",
    });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("first-time set-up verifies the new authenticator from the form", async () => {
    auth.getClaims.mockResolvedValueOnce(claims("aal1"));
    auth.mfa.challengeAndVerify.mockResolvedValueOnce(err("mfa_verification_failed", 422));
    expect(await A.enrolStep(null, form({ code: "654321", factor: "new-factor" }))).toMatchObject({ error: "wrong" });
    expect(auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: "new-factor", code: "654321" });
    expect(auth.mfa.listFactors).not.toHaveBeenCalled();
  });

  it("set-up from Settings (Stage 5) goes back to Settings; any other next is ignored", async () => {
    auth.getClaims.mockResolvedValueOnce(claims("aal1")).mockResolvedValueOnce(claims("aal2"));
    auth.mfa.challengeAndVerify.mockResolvedValueOnce({ error: null });
    client.rpc.mockResolvedValueOnce({ data: STAFF_ONE, error: null });
    expect(await A.enrolStep(null, form({ code: "654321", factor: "f2", next: "settings" }))).toMatchObject({
      go: "/admin/settings?done=mfa_on",
    });
    auth.getClaims.mockResolvedValueOnce(claims("aal1")).mockResolvedValueOnce(claims("aal2"));
    auth.mfa.challengeAndVerify.mockResolvedValueOnce({ error: null });
    client.rpc.mockResolvedValueOnce({ data: STAFF_ONE, error: null });
    expect(await A.enrolStep(null, form({ code: "654321", factor: "f2", next: "https://evil.test" }))).toMatchObject({
      go: "/admin",
    });
  });
});

describe("forgot password", () => {
  it("the same answer whether or not the address has an account", async () => {
    auth.resetPasswordForEmail.mockResolvedValueOnce({ error: null });
    expect(await A.forgotStep(null, form({ email: "a@b.test" }))).toMatchObject({ done: true });
    auth.resetPasswordForEmail.mockResolvedValueOnce(err("user_not_found"));
    expect(await A.forgotStep(null, form({ email: "nobody@b.test" }))).toMatchObject({ done: true });
    auth.resetPasswordForEmail.mockResolvedValueOnce(err("over_email_send_rate_limit", 429));
    expect(await A.forgotStep(null, form({ email: "a@b.test" }))).toMatchObject({ error: "rate_limited" });
  });
});

describe("invitation and reset links", () => {
  const hash = "pkce_0123456789abcdef0123456789abcdef";

  it("opening the link (GET) shows a button and uses nothing", async () => {
    const Page = (await import("@/app/admin/(sign-in)/auth/confirm/page")).default;
    await Page({ searchParams: Promise.resolve({ token_hash: hash, type: "invite" }) } as never);
    await Page({ searchParams: Promise.resolve({ token_hash: hash, type: "recovery" }) } as never);
    expect(adminSupabase).not.toHaveBeenCalled();
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });

  it("the button's POST uses the token once; a bad or used link gets its own message", async () => {
    expect(await A.confirmLinkStep(null, form({ token_hash: "x", type: "invite" }))).toMatchObject({
      error: "invalid",
    });
    expect(await A.confirmLinkStep(null, form({ token_hash: hash, type: "signup" }))).toMatchObject({
      error: "invalid",
    });
    auth.verifyOtp.mockResolvedValueOnce(err("otp_expired", 403));
    expect(await A.confirmLinkStep(null, form({ token_hash: hash, type: "invite" }))).toMatchObject({
      error: "expired_invite",
    });
    auth.verifyOtp.mockResolvedValueOnce(err("otp_expired", 403));
    expect(await A.confirmLinkStep(null, form({ token_hash: hash, type: "recovery" }))).toMatchObject({
      error: "expired_recovery",
    });
    auth.verifyOtp.mockResolvedValueOnce({ error: null });
    expect(await A.confirmLinkStep(null, form({ token_hash: hash, type: "invite" }))).toMatchObject({
      go: "/admin/set-password",
    });
    expect(auth.verifyOtp).toHaveBeenLastCalledWith({ token_hash: hash, type: "invite" });
  });
});

describe("choosing a password", () => {
  it("length and repeat are checked first", async () => {
    expect(await A.setPasswordStep(null, form({ password: "short", repeat: "short" }))).toMatchObject({
      error: "short",
    });
    expect(await A.setPasswordStep(null, form({ password: "x".repeat(73), repeat: "x".repeat(73) }))).toMatchObject({
      error: "long",
    });
    expect(await A.setPasswordStep(null, form({ password: OK_PHRASE, repeat: `${OK_PHRASE}x` }))).toMatchObject({
      error: "mismatch",
      field: "repeat",
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("someone with an authenticator passes it before the password changes", async () => {
    auth.getClaims.mockResolvedValueOnce(claims("aal1"));
    expect(await A.setPasswordStep(null, form({ password: OK_PHRASE, repeat: OK_PHRASE }))).toMatchObject({
      go: "/admin/login?next=set-password",
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("invitation: saved, then on to the authenticator set-up; a weak password is refused", async () => {
    auth.mfa.listFactors.mockResolvedValue({ data: { all: [], totp: [] }, error: null });
    auth.getClaims.mockResolvedValue(claims("aal1"));
    auth.updateUser.mockResolvedValueOnce(err("weak_password", 422));
    expect(await A.setPasswordStep(null, form({ password: WEAK_PHRASE, repeat: WEAK_PHRASE }))).toMatchObject({
      error: "weak",
    });
    auth.updateUser.mockResolvedValueOnce({ error: null });
    expect(await A.setPasswordStep(null, form({ password: OK_PHRASE, repeat: OK_PHRASE }))).toMatchObject({
      go: "/admin/login?notice=password-set",
    });
  });
});

describe("sign-out (POST /admin/logout)", () => {
  const logout = async (headers: Record<string, string>) => {
    const { POST } = await import("@/app/admin/logout/route");
    return POST(new Request("https://admin.example.test/admin/leads/x", { method: "POST", headers }));
  };
  const SAME = { origin: "https://admin.example.test", host: "admin.example.test", "sec-fetch-site": "same-origin" };

  it("ends this session and loads the sign-in page in full (303)", async () => {
    const res = await logout(SAME);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin/login?notice=signed-out");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("another site cannot sign a person out", async () => {
    expect((await logout({ origin: "https://evil.test", host: "admin.example.test" })).status).toBe(403);
    expect((await logout({ ...SAME, "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect(auth.signOut).not.toHaveBeenCalled();
  });
});

describe("the steps' address (POST /admin/session/<step>)", () => {
  const SAME = { origin: "https://admin.example.test", host: "admin.example.test", "sec-fetch-site": "same-origin" };
  const send = async (step: string, headers: Record<string, string>, body: FormData | string = form({})) => {
    const { POST } = await import("@/app/admin/session/[step]/route");
    const request = new Request(`https://admin.example.test/admin/session/${step}`, { method: "POST", headers, body });
    return POST(request, { params: Promise.resolve({ step }) });
  };

  it("answers JSON that no cache keeps", async () => {
    const res = await send("sign-in", SAME, form({ n: "4" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.json()).toEqual({ error: "email", field: "email", n: 5 });
  });

  it("another site cannot send a step; an unknown step does not exist", async () => {
    const fields = form({ email: "staff@example.test", password: OK_PHRASE });
    expect((await send("sign-in", { origin: "https://evil.test", host: "admin.example.test" }, fields)).status).toBe(
      403,
    );
    expect((await send("sign-in", { ...SAME, "sec-fetch-site": "cross-site" }, fields)).status).toBe(403);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    for (const step of ["toString", "__proto__", "constructor", "logout"]) {
      expect((await send(step, SAME)).status, step).toBe(404);
    }
  });

  it("a failure it did not expect is 'unavailable', with no details", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    auth.signInWithPassword.mockRejectedValueOnce(new Error("socket hang up staff@example.test"));
    const res = await send("sign-in", SAME, form({ email: "staff@example.test", password: OK_PHRASE }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "unavailable", n: 1 });
    expect(warn.mock.calls.flat().join(" ")).not.toContain("staff@example.test");
    warn.mockRestore();
  });
});

describe("authProblem", () => {
  it("maps codes, never revealing whether an account exists", () => {
    expect(authProblem({ code: "user_not_found", status: 400 })).toBe("invalid");
    expect(authProblem({ code: "invalid_credentials", status: 400 })).toBe("invalid");
    expect(authProblem({ status: 429 })).toBe("rate_limited");
    expect(authProblem({ code: "mfa_verification_failed", status: 422 })).toBe("wrong_code");
    expect(authProblem({ code: "otp_expired", status: 403 })).toBe("expired");
    expect(authProblem({ code: "weak_password" })).toBe("weak");
    expect(authProblem({ status: 503 })).toBe("unavailable");
    expect(authProblem(null)).toBe("unavailable");
  });
});
