import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const client = {
  auth: { getClaims: vi.fn(), mfa: { listFactors: vi.fn() } },
  rpc: vi.fn(),
};
/** Auth's list of the person's verified authenticators. */
const factorsOf = (n: number) => ({
  data: { totp: Array.from({ length: n }, () => ({ id: "f" })), all: [] },
  error: null,
});
vi.mock("@/lib/supabase/admin-server", () => ({ adminSupabase: vi.fn(async () => client) }));
const redirect = vi.fn((to: string) => {
  throw new Error(`NEXT_REDIRECT ${to}`);
});
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to), notFound: () => notFound() }));

const { readAccess, AdminUnavailable, SESSION_MAX_SECONDS, signedInAt, member, codeCheckedAt } =
  await import("@/lib/admin/access");
const { requireStaffPage, requireOwnerPage, staffOrNull } = await import("@/lib/admin/guard");
const { decide, homeTarget } = await import("@/lib/admin/routing");
const { codeNeeded } = await import("@/lib/admin/format");
const { ADMIN_COOKIE, adminCookieOptions } = await import("@/lib/admin/cookies");

const USER = crypto.randomUUID();
const nowSec = () => Math.floor(Date.now() / 1000);
/** A token signed in `ago` seconds ago (password, then the authenticator a moment later). */
const amr = (ago = 60) => [
  { method: "totp", timestamp: nowSec() - ago + 5 },
  { method: "password", timestamp: nowSec() - ago },
];
const EMAIL = "staff.one@example.test";
const claims = (extra: Record<string, unknown>) => ({
  data: { claims: { sub: USER, email: EMAIL, amr: amr(), ...extra } },
  error: null,
});
/** admin_me's answer for a member with MFA (Stage 5: with the authenticator and the policy). */
const ME = { allowed: true, role: "staff", name: "Staff One", has_factor: true, policy: "required" } as const;
const OWNER_ME = { allowed: true, role: "owner", name: "Owner One", has_factor: true, policy: "required" } as const;
const STAFF_ACCESS = {
  state: "staff",
  userId: USER,
  role: "staff",
  name: "Staff One",
  email: EMAIL,
  codeAt: null,
  aal: "aal2",
  hasFactor: true,
  policy: "required",
} as const;
/** readAccess's answer for ME: with the time of the sign-in's code check (amr). */
const READ_STAFF = { ...STAFF_ACCESS, codeAt: expect.any(Number) };

beforeEach(() => {
  client.auth.getClaims.mockReset();
  client.auth.mfa.listFactors.mockReset();
  client.auth.mfa.listFactors.mockResolvedValue(factorsOf(0));
  client.rpc.mockReset();
  redirect.mockClear();
});

describe("readAccess: the same rule as public.is_staff_mfa() (asked through admin_me)", () => {
  it("no session, an invalid token or a token without a user: signed out, and the database is not asked", async () => {
    for (const answer of [
      { data: null, error: null },
      { data: null, error: { message: "invalid JWT" } },
      { data: { claims: { aal: "aal2" } }, error: null },
      { data: { claims: { sub: "", aal: "aal2" } }, error: null },
    ]) {
      client.auth.getClaims.mockResolvedValueOnce(answer);
      expect(await readAccess(client as never)).toEqual({ state: "signed-out" });
    }
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("password only (aal1, or no aal claim) with an authenticator: the code screen, and no admin function is called", async () => {
    for (const extra of [{ aal: "aal1" }, {}]) {
      client.auth.getClaims.mockResolvedValueOnce(claims(extra));
      client.auth.mfa.listFactors.mockResolvedValueOnce(factorsOf(1));
      expect(await readAccess(client as never)).toEqual({ state: "needs-code", userId: USER });
    }
    expect(client.rpc).not.toHaveBeenCalled();
    // Auth cannot say: unavailable, never access.
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal1" }));
    client.auth.mfa.listFactors.mockResolvedValueOnce({ data: null, error: { code: "unexpected_failure" } });
    await expect(readAccess(client as never)).rejects.toBeInstanceOf(AdminUnavailable);
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("password only without an authenticator: the database decides (E2), the set-up unless it is case 6", async () => {
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal1" }));
    client.rpc.mockResolvedValueOnce({ data: { allowed: false, has_factor: false }, error: null });
    expect(await readAccess(client as never)).toEqual({ state: "needs-enrol", userId: USER });
    // An answer that does not say: the code screen (never access).
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal1" }));
    client.rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await readAccess(client as never)).toEqual({ state: "needs-code", userId: USER });
    // A database that lets a staff member WITH an authenticator in on the password alone
    // (Auth and the database disagree) is still refused by the app: the code screen.
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal1" }));
    client.rpc.mockResolvedValueOnce({ data: ME, error: null });
    expect(await readAccess(client as never)).toEqual({ state: "needs-code", userId: USER });
    // Case 6: staff, no authenticator, the rule Optional: in on the password.
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal1" }));
    client.rpc.mockResolvedValueOnce({ data: { ...ME, has_factor: false, policy: "optional" }, error: null });
    expect(await readAccess(client as never)).toMatchObject({ state: "staff", aal: "aal1", hasFactor: false });
    expect(client.rpc).toHaveBeenCalledWith("admin_me");
  });

  it("the menu's email comes from the verified token: no other request; none in the token is empty", async () => {
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal2" }));
    client.rpc.mockResolvedValueOnce({ data: ME, error: null });
    expect(await readAccess(client as never)).toMatchObject({ state: "staff", email: EMAIL });
    expect(client.rpc).toHaveBeenCalledTimes(1);
    for (const email of [undefined, 42, null]) {
      client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal2", email }));
      client.rpc.mockResolvedValueOnce({ data: ME, error: null });
      expect(await readAccess(client as never)).toMatchObject({ state: "staff", email: "" });
    }
  });

  it("aal2: staff only when the database says so", async () => {
    client.auth.getClaims.mockResolvedValue(claims({ aal: "aal2" }));
    client.rpc.mockResolvedValueOnce({ data: { allowed: false }, error: null });
    expect(await readAccess(client as never)).toEqual({ state: "no-access", userId: USER });
    client.rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await readAccess(client as never)).toEqual({ state: "no-access", userId: USER });
    client.rpc.mockResolvedValueOnce({ data: "true", error: null });
    expect(await readAccess(client as never)).toEqual({ state: "no-access", userId: USER });
    client.rpc.mockResolvedValueOnce({ data: true, error: null });
    expect(await readAccess(client as never)).toEqual({ state: "no-access", userId: USER });
    client.rpc.mockResolvedValueOnce({ data: ME, error: null });
    expect(await readAccess(client as never)).toEqual(READ_STAFF);
    client.rpc.mockResolvedValueOnce({ data: OWNER_ME, error: null });
    expect(await readAccess(client as never)).toEqual({
      state: "staff",
      userId: USER,
      role: "owner",
      name: "Owner One",
      email: EMAIL,
      codeAt: nowSec() - 60 + 5,
      aal: "aal2",
      hasFactor: true,
      policy: "required",
    });
    expect(client.rpc).toHaveBeenCalledWith("admin_me");
  });

  it("the database's answer is read strictly: an unknown role, a missing name or allowed not true is no access", () => {
    expect(member(ME)).toEqual({ role: "staff", name: "Staff One", hasFactor: true, policy: "required" });
    for (const bad of [
      { ...ME, allowed: "true" },
      { ...ME, role: "admin" },
      { ...ME, role: undefined },
      { ...ME, name: "" },
      { ...ME, name: "   " },
      { ...ME, name: "x".repeat(101) },
      { ...ME, name: 7 },
      { ...ME, has_factor: "true" },
      { ...ME, has_factor: undefined },
      { ...ME, policy: "off" },
      { ...ME, policy: undefined },
      [ME],
      "owner",
    ]) {
      expect(member(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it("8 hours after sign-in the session is over, even with a fresh token; the database is not asked", async () => {
    client.auth.getClaims.mockResolvedValueOnce(
      claims({ aal: "aal2", amr: amr(SESSION_MAX_SECONDS + 30), iat: nowSec() }),
    );
    expect(await readAccess(client as never)).toEqual({ state: "expired", userId: USER });
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal1", amr: amr(SESSION_MAX_SECONDS + 30) }));
    expect(await readAccess(client as never)).toEqual({ state: "expired", userId: USER });
    // No sign-in time at all: treated as too old.
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal2", amr: undefined }));
    expect(await readAccess(client as never)).toEqual({ state: "expired", userId: USER });
    expect(client.rpc).not.toHaveBeenCalled();
    // Just inside the 8 hours: still asked.
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal2", amr: amr(SESSION_MAX_SECONDS - 60) }));
    client.rpc.mockResolvedValueOnce({ data: ME, error: null });
    expect(await readAccess(client as never)).toEqual(READ_STAFF);
  });

  it("the code was last checked at the newest totp time in amr (L2); a dialog asks again a minute before 5 minutes", () => {
    expect(
      codeCheckedAt([
        { method: "totp", timestamp: 200 },
        { method: "password", timestamp: 100 },
        { method: "totp", timestamp: 300 },
      ]),
    ).toBe(300);
    expect(codeCheckedAt([{ method: "password", timestamp: 100 }])).toBeNull();
    expect(codeCheckedAt([{ method: "totp", timestamp: "300" }])).toBeNull();
    expect(codeCheckedAt(undefined)).toBeNull();
    expect(codeNeeded(null, 1000)).toBe(true);
    expect(codeNeeded(1000, 1000 + 239)).toBe(false);
    expect(codeNeeded(1000, 1000 + 241)).toBe(true);
    // A time ahead of the clock by more than a minute is not trusted.
    expect(codeNeeded(1000 + 120, 1000)).toBe(true);
  });

  it("the sign-in time is the earliest valid amr time", () => {
    expect(
      signedInAt([
        { method: "totp", timestamp: 200 },
        { method: "password", timestamp: 100 },
      ]),
    ).toBe(100);
    expect(signedInAt([{ method: "password", timestamp: "100" }, { method: "otp" }])).toBeNull();
    expect(signedInAt("password")).toBeNull();
    expect(signedInAt([])).toBeNull();
  });

  it("a database error is an error, never access", async () => {
    client.auth.getClaims.mockResolvedValue(claims({ aal: "aal2" }));
    client.rpc.mockResolvedValueOnce({ data: ME, error: { code: "PGRST301" } });
    await expect(readAccess(client as never)).rejects.toBeInstanceOf(AdminUnavailable);
  });
});

describe("guard for pages, actions and route handlers", () => {
  it("pages: anything but staff goes to the sign-in page", async () => {
    for (const [answer, ok] of [
      [{ data: null, error: null }, null],
      [claims({ aal: "aal1" }), { allowed: false, has_factor: true }],
      [claims({ aal: "aal2" }), { allowed: false }],
    ] as const) {
      client.auth.getClaims.mockResolvedValueOnce(answer);
      if (ok !== null) client.rpc.mockResolvedValueOnce({ data: ok, error: null });
      await expect(requireStaffPage()).rejects.toThrow("NEXT_REDIRECT /admin/login");
    }
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal2" }));
    client.rpc.mockResolvedValueOnce({ data: ME, error: null });
    await expect(requireStaffPage()).resolves.toEqual({
      supabase: client,
      userId: USER,
      role: "staff",
      name: "Staff One",
      email: EMAIL,
      codeAt: expect.any(Number),
      aal: "aal2",
      hasFactor: true,
      policy: "required",
    });
  });

  it("owner pages: a staff member gets the not-found page; an owner gets in; anyone else signs in", async () => {
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal2" }));
    client.rpc.mockResolvedValueOnce({ data: ME, error: null });
    await expect(requireOwnerPage()).rejects.toThrow("NEXT_NOT_FOUND");
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal1" }));
    client.rpc.mockResolvedValueOnce({ data: { allowed: false, has_factor: true }, error: null });
    await expect(requireOwnerPage()).rejects.toThrow("NEXT_REDIRECT /admin/login");
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal2" }));
    client.rpc.mockResolvedValueOnce({ data: OWNER_ME, error: null });
    await expect(requireOwnerPage()).resolves.toEqual({
      supabase: client,
      userId: USER,
      role: "owner",
      name: "Owner One",
      email: EMAIL,
      codeAt: expect.any(Number),
      aal: "aal2",
      hasFactor: true,
      policy: "required",
    });
  });

  it("actions and route handlers: null unless staff", async () => {
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal1" }));
    client.rpc.mockResolvedValueOnce({ data: { allowed: false, has_factor: true }, error: null });
    expect(await staffOrNull()).toBeNull();
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal2" }));
    client.rpc.mockResolvedValueOnce({ data: { allowed: false }, error: null });
    expect(await staffOrNull()).toBeNull();
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal2" }));
    client.rpc.mockResolvedValueOnce({ data: ME, error: null });
    expect(await staffOrNull()).toEqual({
      supabase: client,
      userId: USER,
      role: "staff",
      name: "Staff One",
      email: EMAIL,
      codeAt: expect.any(Number),
      aal: "aal2",
      hasFactor: true,
      policy: "required",
    });
  });
});

describe("proxy decision", () => {
  const staff = STAFF_ACCESS;
  const mfa = { state: "needs-code", userId: USER } as const;
  const enrol = { state: "needs-enrol", userId: USER } as const;
  const out = { state: "signed-out" } as const;
  const none = { state: "no-access", userId: USER } as const;

  it("protected pages: only staff pass; no-access is signed out", () => {
    for (const path of ["/admin", "/admin/", "/admin/leads/abc", "/admin/audit", "/admin/leads/export"]) {
      expect(decide(path, staff)).toEqual({ kind: "next" });
      expect(decide(path, out)).toEqual({ kind: "redirect", to: "/admin/login" });
      expect(decide(path, mfa)).toEqual({ kind: "redirect", to: "/admin/login" });
      expect(decide(path, enrol)).toEqual({ kind: "redirect", to: "/admin/login" });
      expect(decide(path, none)).toEqual({ kind: "redirect", to: "/admin/login?notice=no-access", signOut: true });
    }
  });

  it("sign-in pages are open; a staff member on /admin/login goes to the leads", () => {
    for (const path of ["/admin/login", "/admin/auth/confirm", "/admin/set-password"]) {
      for (const who of [out, mfa, enrol, none]) expect(decide(path, who)).toEqual({ kind: "next" });
    }
    expect(decide("/admin/login", staff)).toEqual({ kind: "redirect", to: "/admin" });
    expect(decide("/admin/set-password", staff)).toEqual({ kind: "next" });
  });

  it("past the 8 hours: signed out and sent to the sign-in page from any admin address", () => {
    const old = { state: "expired", userId: USER } as const;
    for (const path of ["/admin", "/admin/leads/abc", "/admin/login", "/admin/set-password"]) {
      expect(decide(path, old)).toEqual({ kind: "redirect", to: "/admin/login?notice=timed-out", signOut: true });
    }
  });

  it("sign-out is open in every state, so the code screen can use it too", () => {
    const old = { state: "expired", userId: USER } as const;
    for (const who of [staff, mfa, out, none, old, "unavailable" as const]) {
      expect(decide("/admin/logout", who)).toEqual({ kind: "next" });
    }
  });

  it("the sign-in steps' address is open in every state (each step checks the session)", () => {
    const old = { state: "expired", userId: USER } as const;
    for (const who of [staff, mfa, out, none, old, "unavailable" as const]) {
      expect(decide("/admin/session/code", who)).toEqual({ kind: "next" });
    }
    // Only below /admin/session/: a look-alike is a protected page like any other.
    expect(decide("/admin/session", out)).toEqual({ kind: "redirect", to: "/admin/login" });
    expect(decide("/admin/sessions/x", out)).toEqual({ kind: "redirect", to: "/admin/login" });
  });

  it("a database outage lets the page show its error state (the page's guard still refuses)", () => {
    expect(decide("/admin", "unavailable")).toEqual({ kind: "next" });
  });

  it("a look-alike path is not a sign-in page", () => {
    expect(decide("/admin/login-x", out)).toEqual({ kind: "redirect", to: "/admin/login" });
    expect(decide("/admin/auth/confirm/x", out)).toEqual({ kind: "redirect", to: "/admin/login" });
  });
});

describe("/admin is the Dashboard; an old link to the list goes to the leads with a plain redirect (homeTarget)", () => {
  const q = (s: string) => new URLSearchParams(s);
  it("only /admin itself, with the status and page of an old link kept", () => {
    // Stage 7: /admin itself is the Dashboard (docs/admin-v2-plan.md, "Agreed", correction 3).
    expect(homeTarget("/admin", q(""))).toBeNull();
    expect(homeTarget("/admin/", q(""))).toBeNull();
    expect(homeTarget("/admin", q("range=90&form=contact"))).toBeNull();
    expect(homeTarget("/admin", q("status=new&page=2"))).toBe("/admin/leads?status=new&page=2");
    expect(homeTarget("/admin", q("page=3&x=<script>&next=https://evil.example"))).toBe("/admin/leads?page=3");
    for (const path of ["/admin/leads", "/admin/login", "/admin/activity", "/admin/admin", "/administrator"]) {
      expect(homeTarget(path, q("status=new")), path).toBeNull();
    }
  });
});

describe("session cookie", () => {
  it("HttpOnly, Secure, SameSite=Strict, path /admin, 8 hours", () => {
    expect(ADMIN_COOKIE).toEqual({ path: "/admin", httpOnly: true, secure: true, sameSite: "strict", maxAge: 28_800 });
  });

  it("every write keeps 8 hours over @supabase/ssr's 400 days; a deletion stays a deletion", () => {
    expect(adminCookieOptions({ ...ADMIN_COOKIE, maxAge: 400 * 24 * 60 * 60 }).maxAge).toBe(28_800);
    expect(adminCookieOptions({ ...ADMIN_COOKIE, maxAge: 0 }).maxAge).toBe(0);
    expect(adminCookieOptions({ path: "/admin" } as { path: string; maxAge?: number })).toEqual({
      path: "/admin",
      maxAge: 28_800,
    });
  });
});
