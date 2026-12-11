import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mfa = { listFactors: vi.fn(), challengeAndVerify: vi.fn() };
const owner = { supabase: { rpc: vi.fn(), auth: { mfa } }, userId: crypto.randomUUID(), role: "owner" };
const staffOrNull = vi.fn();
vi.mock("@/lib/admin/guard", () => ({ staffOrNull: () => staffOrNull() }));

// redirect() ends the action by throwing; the test reads where it was sent.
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

const { deleteAction } = await import("@/actions/admin-owner");
const { readReason } = await import("@/lib/admin/owner-step");

const A = crypto.randomUUID();
const B = crypto.randomUUID();
const REASON = "Duplicate of an earlier request";
const form = (fields: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const one of [v].flat()) f.append(k, one);
  return f;
};
const good = { ids: [A, B], reason: REASON, confirm: "DELETE" };
async function run(fields: Record<string, string | string[]>) {
  try {
    return { state: await deleteAction({ n: 2 }, form(fields)) };
  } catch (e) {
    if (e instanceof Redirected) return { to: e.to };
    throw e;
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  staffOrNull.mockResolvedValue(owner);
  owner.supabase.rpc.mockResolvedValue({ data: 2, error: null });
  mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: "factor" }] }, error: null });
  mfa.challengeAndVerify.mockResolvedValue({ data: {}, error: null });
});

describe("delete leads (owners only, C6)", () => {
  it("an owner deletes the leads with a reason; the list then says how many", async () => {
    expect(await run({ ...good, reason: `  ${REASON}\r\n` })).toEqual({ to: "/admin/leads?done=deleted&n=2" });
    expect(owner.supabase.rpc).toHaveBeenCalledWith("admin_delete_leads", { p_ids: [A, B], p_reason: REASON });
    // No code typed: nothing is checked with Auth; the database decides (AD001 if too old).
    expect(mfa.challengeAndVerify).not.toHaveBeenCalled();
  });

  it("signed out: to the sign-in page; a staff member: refused; neither reaches the database", async () => {
    staffOrNull.mockResolvedValueOnce(null);
    expect(await run(good)).toEqual({ to: "/admin/login?notice=timed-out" });
    staffOrNull.mockResolvedValueOnce({ ...owner, role: "staff" });
    expect(await run(good)).toEqual({ state: { error: "refused", n: 3 } });
    staffOrNull.mockRejectedValueOnce(new Error("down"));
    expect(await run(good)).toEqual({ state: { error: "unavailable", n: 3 } });
    expect(owner.supabase.rpc).not.toHaveBeenCalled();
  });

  it("ids: one to 30 real ids, no repeats", async () => {
    for (const ids of [[], ["not-an-id"], [A, A], Array.from({ length: 31 }, () => crypto.randomUUID())]) {
      expect(await run({ ...good, ids })).toEqual({ state: { error: "invalid", n: 3 } });
    }
    expect(owner.supabase.rpc).not.toHaveBeenCalled();
  });

  it("a reason of 10 to 300 characters, then the confirm word, both before the code is checked", async () => {
    for (const reason of ["", "too short", "x".repeat(301)]) {
      expect(await run({ ...good, reason, code: "123456" })).toEqual({ state: { error: "reason", n: 3 } });
    }
    for (const confirm of ["", "delete it", "DELET"]) {
      expect(await run({ ...good, confirm, code: "123456" })).toEqual({ state: { error: "confirm", n: 3 } });
    }
    expect(mfa.challengeAndVerify).not.toHaveBeenCalled();
    expect(owner.supabase.rpc).not.toHaveBeenCalled();
    // The word in any case, with spaces around it, is accepted.
    expect(await run({ ...good, confirm: " delete " })).toEqual({ to: "/admin/leads?done=deleted&n=2" });
  });

  it("a typed code is checked with Auth before the delete; a wrong one deletes nothing", async () => {
    expect(await run({ ...good, code: "123 456" })).toEqual({ to: "/admin/leads?done=deleted&n=2" });
    expect(mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: "factor", code: "123456" });

    vi.clearAllMocks();
    mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: "factor" }] }, error: null });
    mfa.challengeAndVerify.mockResolvedValueOnce({
      data: null,
      error: { name: "AuthApiError", status: 422, code: "mfa_verification_failed" },
    });
    expect(await run({ ...good, code: "654321" })).toEqual({ state: { error: "code_wrong", n: 3 } });
    expect(await run({ ...good, code: "65432" })).toEqual({ state: { error: "code_format", n: 3 } });
    mfa.challengeAndVerify.mockResolvedValueOnce({
      data: null,
      error: { name: "AuthApiError", status: 401, code: "session_expired" },
    });
    expect(await run({ ...good, code: "654321" })).toEqual({ to: "/admin/login?notice=timed-out" });
    expect(owner.supabase.rpc).not.toHaveBeenCalled();
  });

  it("the database's refusals in the dialog's words; the log has the code only", async () => {
    for (const [code, error] of [
      ["AD001", "code_needed"],
      ["42501", "refused"],
      ["22023", "invalid"],
      ["P0002", "missing"],
      // Stage 5: a deadlock or a serialization failure (two owners at once) says "try again".
      ["40001", "try_again"],
      ["40P01", "try_again"],
      ["XX000", "unavailable"],
    ] as const) {
      owner.supabase.rpc.mockResolvedValueOnce({ data: null, error: { code, message: `lead ${A}` } });
      expect(await run(good)).toEqual({ state: { error, n: 3 } });
    }
    const logged = JSON.stringify((console.warn as unknown as { mock: { calls: unknown[] } }).mock.calls);
    expect(logged).not.toContain(A);
    expect(logged).not.toContain(REASON);
  });
});

describe("the reason", () => {
  it("is trimmed, counts a Windows line break as one, and must be 10 to 300 characters", () => {
    expect(readReason("  Duplicate\r\nentry  ")).toBe("Duplicate\nentry");
    expect(readReason("123456789")).toBeNull();
    expect(readReason("x".repeat(300))).toHaveLength(300);
    expect(readReason("x".repeat(301))).toBeNull();
    expect(readReason(null)).toBeNull();
  });
});
