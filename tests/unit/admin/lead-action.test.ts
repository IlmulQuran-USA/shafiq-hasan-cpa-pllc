import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const staff = { supabase: { rpc: vi.fn() }, userId: "staff" };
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

const { updateLeadAction } = await import("@/actions/admin-leads");

const ID = crypto.randomUUID();
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const good = { id: ID, status: "booked", staff_note: "  Called back.\r\nBooked for Monday.  " };

async function run(fields: Record<string, string>) {
  try {
    return { state: await updateLeadAction({ n: 4 }, form(fields)) };
  } catch (e) {
    if (e instanceof Redirected) return { to: e.to };
    throw e;
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  staffOrNull.mockResolvedValue(staff);
  staff.supabase.rpc.mockResolvedValue({ data: true, error: null });
});

describe("updateLeadAction (status and staff note)", () => {
  it("saves a trimmed note with plain line breaks, then opens the lead with a saved notice", async () => {
    expect(await run(good)).toEqual({ to: `/admin/leads/${ID}?saved=1` });
    expect(staff.supabase.rpc).toHaveBeenCalledWith("admin_update_lead", {
      p_id: ID,
      p_status: "booked",
      p_staff_note: "Called back.\nBooked for Monday.",
    });
  });

  it("an empty note is saved as no note", async () => {
    await run({ ...good, staff_note: "   " });
    expect(staff.supabase.rpc.mock.calls[0][1].p_staff_note).toBeNull();
    await run({ id: ID, status: "new" });
    expect(staff.supabase.rpc.mock.calls[1][1].p_staff_note).toBeNull();
  });

  it("bad input: a named error and nothing sent to the database", async () => {
    expect(await run({ ...good, id: "1; drop table leads" })).toEqual({ state: { error: "missing", n: 5 } });
    expect(await run({ ...good, status: "deleted" })).toEqual({ state: { error: "status", n: 5 } });
    expect(await run({ ...good, staff_note: "x".repeat(2001) })).toEqual({ state: { error: "note_long", n: 5 } });
    expect(staff.supabase.rpc).not.toHaveBeenCalled();
  });

  it("2000 characters is allowed; a CRLF counts as one", async () => {
    expect(await run({ ...good, staff_note: `${"x".repeat(1000)}\r\n${"y".repeat(999)}` })).toEqual({
      to: `/admin/leads/${ID}?saved=1`,
    });
  });

  it("not staff any more: to the sign-in page, nothing read or changed", async () => {
    staffOrNull.mockResolvedValue(null);
    expect(await run(good)).toEqual({ to: "/admin/login?notice=timed-out" });
    expect(staff.supabase.rpc).not.toHaveBeenCalled();
  });

  it("the database refuses or is down: unavailable, and the log holds the code only", async () => {
    staff.supabase.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "not allowed Called back." } });
    expect(await run(good)).toEqual({ state: { error: "unavailable", n: 5 } });
    expect(String(vi.mocked(console.warn).mock.calls[0][0])).toBe("[admin] update-lead failed (42501)");
    staffOrNull.mockRejectedValue(new Error("down"));
    expect(await run(good)).toEqual({ state: { error: "unavailable", n: 5 } });
  });

  it("an unknown lead: missing", async () => {
    staff.supabase.rpc.mockResolvedValue({ data: false, error: null });
    expect(await run(good)).toEqual({ state: { error: "missing", n: 5 } });
  });
});
