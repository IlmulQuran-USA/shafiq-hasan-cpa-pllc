import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const client = {
  auth: { getClaims: vi.fn() },
  rpc: vi.fn(),
};
vi.mock("@/lib/supabase/admin-server", () => ({ adminSupabase: vi.fn(async () => client) }));
const redirect = vi.fn((to: string) => {
  throw new Error(`NEXT_REDIRECT ${to}`);
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));

const { readAccess, AdminUnavailable } = await import("@/lib/admin/access");
const { requireStaffPage, staffOrNull } = await import("@/lib/admin/guard");
const { decide } = await import("@/lib/admin/routing");
const { ADMIN_COOKIE } = await import("@/lib/admin/cookies");

const USER = "00000000-0000-4000-8000-00000000a001";
const claims = (extra: Record<string, unknown>) => ({ data: { claims: { sub: USER, ...extra } }, error: null });

beforeEach(() => {
  client.auth.getClaims.mockReset();
  client.rpc.mockReset();
  redirect.mockClear();
});

describe("readAccess: the same rule as public.is_staff_mfa()", () => {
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

  it("password only (aal1, or no aal claim): needs the second factor, and the database is not asked", async () => {
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal1" }));
    expect(await readAccess(client as never)).toEqual({ state: "needs-mfa", userId: USER });
    client.auth.getClaims.mockResolvedValueOnce(claims({}));
    expect(await readAccess(client as never)).toEqual({ state: "needs-mfa", userId: USER });
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("aal2: staff only when the database says so", async () => {
    client.auth.getClaims.mockResolvedValue(claims({ aal: "aal2" }));
    client.rpc.mockResolvedValueOnce({ data: false, error: null });
    expect(await readAccess(client as never)).toEqual({ state: "no-access", userId: USER });
    client.rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await readAccess(client as never)).toEqual({ state: "no-access", userId: USER });
    client.rpc.mockResolvedValueOnce({ data: "true", error: null });
    expect(await readAccess(client as never)).toEqual({ state: "no-access", userId: USER });
    client.rpc.mockResolvedValueOnce({ data: true, error: null });
    expect(await readAccess(client as never)).toEqual({ state: "staff", userId: USER });
    expect(client.rpc).toHaveBeenCalledWith("is_staff_mfa");
  });

  it("a database error is an error, never access", async () => {
    client.auth.getClaims.mockResolvedValue(claims({ aal: "aal2" }));
    client.rpc.mockResolvedValueOnce({ data: true, error: { code: "PGRST301" } });
    await expect(readAccess(client as never)).rejects.toBeInstanceOf(AdminUnavailable);
  });
});

describe("guard for pages, actions and route handlers", () => {
  it("pages: anything but staff goes to the sign-in page", async () => {
    for (const [answer, ok] of [
      [{ data: null, error: null }, null],
      [claims({ aal: "aal1" }), null],
      [claims({ aal: "aal2" }), false],
    ] as const) {
      client.auth.getClaims.mockResolvedValueOnce(answer);
      if (ok !== null) client.rpc.mockResolvedValueOnce({ data: ok, error: null });
      await expect(requireStaffPage()).rejects.toThrow("NEXT_REDIRECT /admin/login");
    }
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal2" }));
    client.rpc.mockResolvedValueOnce({ data: true, error: null });
    await expect(requireStaffPage()).resolves.toEqual({ supabase: client, userId: USER });
  });

  it("actions and route handlers: null unless staff", async () => {
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal1" }));
    expect(await staffOrNull()).toBeNull();
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal2" }));
    client.rpc.mockResolvedValueOnce({ data: false, error: null });
    expect(await staffOrNull()).toBeNull();
    client.auth.getClaims.mockResolvedValueOnce(claims({ aal: "aal2" }));
    client.rpc.mockResolvedValueOnce({ data: true, error: null });
    expect(await staffOrNull()).toEqual({ supabase: client, userId: USER });
  });
});

describe("proxy decision", () => {
  const staff = { state: "staff", userId: USER } as const;
  const mfa = { state: "needs-mfa", userId: USER } as const;
  const out = { state: "signed-out" } as const;
  const none = { state: "no-access", userId: USER } as const;

  it("protected pages: only staff pass; no-access is signed out", () => {
    for (const path of ["/admin", "/admin/", "/admin/leads/abc", "/admin/audit", "/admin/leads/export"]) {
      expect(decide(path, staff)).toEqual({ kind: "next" });
      expect(decide(path, out)).toEqual({ kind: "redirect", to: "/admin/login" });
      expect(decide(path, mfa)).toEqual({ kind: "redirect", to: "/admin/login" });
      expect(decide(path, none)).toEqual({ kind: "redirect", to: "/admin/login?notice=no-access", signOut: true });
    }
  });

  it("sign-in pages are open; a staff member on /admin/login goes to the leads", () => {
    for (const path of ["/admin/login", "/admin/auth/confirm", "/admin/set-password"]) {
      for (const who of [out, mfa, none]) expect(decide(path, who)).toEqual({ kind: "next" });
    }
    expect(decide("/admin/login", staff)).toEqual({ kind: "redirect", to: "/admin" });
    expect(decide("/admin/set-password", staff)).toEqual({ kind: "next" });
  });

  it("a database outage lets the page show its error state (the page's guard still refuses)", () => {
    expect(decide("/admin", "unavailable")).toEqual({ kind: "next" });
  });

  it("a look-alike path is not a sign-in page", () => {
    expect(decide("/admin/login-x", out)).toEqual({ kind: "redirect", to: "/admin/login" });
    expect(decide("/admin/auth/confirm/x", out)).toEqual({ kind: "redirect", to: "/admin/login" });
  });
});

describe("session cookie", () => {
  it("HttpOnly, Secure, SameSite=Strict, path /admin, 8 hours", () => {
    expect(ADMIN_COOKIE).toEqual({ path: "/admin", httpOnly: true, secure: true, sameSite: "strict", maxAge: 28_800 });
  });
});
