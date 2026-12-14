import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const ME = crypto.randomUUID();
const staff = { supabase: { rpc: vi.fn() }, userId: ME };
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

const actions = await import("@/actions/admin-leads");
type Action = (prev: { n: number } | null, form: FormData) => Promise<unknown>;

const ID = crypto.randomUUID();
const OTHER = crypto.randomUUID();
const form = (fields: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const one of [v].flat()) f.append(k, one);
  return f;
};
async function run(action: Action, fields: Record<string, string | string[]>) {
  try {
    return { state: await action({ n: 4 }, form(fields)) };
  } catch (e) {
    if (e instanceof Redirected) return { to: e.to };
    throw e;
  }
}
const rpc = () => staff.supabase.rpc;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  staffOrNull.mockResolvedValue(staff);
  rpc().mockResolvedValue({ data: true, error: null });
});

describe("every action: the guard first, then the fields, then one function", () => {
  const each: [string, Action, Record<string, string | string[]>][] = [
    ["assign", actions.assignAction, { id: ID, person: "me" }],
    ["status", actions.statusAction, { id: ID, status: "booked" }],
    ["follow-up", actions.followUpAction, { id: ID, on: "" }],
    ["contact", actions.contactAction, { id: ID, kind: "spoke", note: "" }],
    ["note", actions.noteAction, { id: ID, body: "Hello" }],
    ["bulk", actions.bulkAction, { ids: [ID], status: "booked", person: "" }],
  ];

  it.each(each)("%s: not staff any more → the sign-in page, nothing called", async (_, action, fields) => {
    staffOrNull.mockResolvedValue(null);
    expect(await run(action, fields)).toEqual({ to: "/admin/login?notice=timed-out" });
    expect(rpc()).not.toHaveBeenCalled();
  });

  it.each(each)("%s: the guard fails → unavailable, nothing called", async (_, action, fields) => {
    staffOrNull.mockRejectedValue(new Error("down"));
    expect(await run(action, fields)).toEqual({ state: { error: "unavailable", n: 5 } });
    expect(rpc()).not.toHaveBeenCalled();
  });

  it.each(each)("%s: a bad lead id → invalid, nothing called", async (_, action, fields) => {
    const bad = "ids" in fields ? { ...fields, ids: ["1; drop table leads"] } : { ...fields, id: "1; drop" };
    expect(await run(action, bad)).toEqual({ state: { error: "invalid", n: 5 } });
    expect(rpc()).not.toHaveBeenCalled();
  });

  it.each(each)("%s: the database refuses → unavailable, the log holds the code only", async (_, action, fields) => {
    rpc().mockResolvedValue({ data: null, error: { code: "42501", message: `not allowed ${JSON.stringify(fields)}` } });
    expect(await run(action, fields)).toEqual({ state: { error: "unavailable", n: 5 } });
    const logged = String(vi.mocked(console.warn).mock.calls[0][0]);
    expect(logged).toMatch(/^\[admin\] [a-z-]+ failed \(42501\)$/);
  });

  it.each(each)("%s: the lead is gone (P0002) → missing", async (_, action, fields) => {
    rpc().mockResolvedValue({ data: null, error: { code: "P0002", message: "x" } });
    expect(await run(action, fields)).toEqual({ state: { error: "missing", n: 5 } });
  });
});

describe("person", () => {
  it("I'll take it: your own id; a member; no one", async () => {
    expect(await run(actions.assignAction, { id: ID, person: "me" })).toEqual({
      to: `/admin/leads/${ID}?done=assigned`,
    });
    expect(rpc()).toHaveBeenLastCalledWith("admin_assign_notify", { p_ids: [ID], p_person: ME });
    await run(actions.assignAction, { id: ID, person: OTHER });
    expect(rpc()).toHaveBeenLastCalledWith("admin_assign_notify", { p_ids: [ID], p_person: OTHER });
    await run(actions.assignAction, { id: ID, person: "" });
    expect(rpc()).toHaveBeenLastCalledWith("admin_assign_notify", { p_ids: [ID], p_person: null });
  });

  it("not a current member (22023) → member; any other text → invalid", async () => {
    rpc().mockResolvedValue({ data: null, error: { code: "22023", message: "x" } });
    expect(await run(actions.assignAction, { id: ID, person: OTHER })).toEqual({ state: { error: "member", n: 5 } });
    expect(await run(actions.assignAction, { id: ID, person: "everyone" })).toEqual({
      state: { error: "invalid", n: 5 },
    });
  });
});

describe("status and outcome", () => {
  it("closing needs one of the three outcomes; 'not recorded' is not one", async () => {
    for (const outcome of [undefined, "", "not_recorded", "won"]) {
      const fields = { id: ID, status: "closed", ...(outcome === undefined ? {} : { outcome }) };
      expect(await run(actions.statusAction, fields), String(outcome)).toEqual({ state: { error: "outcome", n: 5 } });
    }
    expect(rpc()).not.toHaveBeenCalled();
    expect(await run(actions.statusAction, { id: ID, status: "closed", outcome: "not_fit" })).toEqual({
      to: `/admin/leads/${ID}?done=status`,
    });
    expect(rpc()).toHaveBeenLastCalledWith("admin_set_status", {
      p_ids: [ID],
      p_status: "closed",
      p_outcome: "not_fit",
    });
  });

  it("any other status sends no outcome, even if one came along", async () => {
    await run(actions.statusAction, { id: ID, status: "booked", outcome: "client" });
    expect(rpc()).toHaveBeenLastCalledWith("admin_set_status", {
      p_ids: [ID],
      p_status: "booked",
      p_outcome: undefined,
    });
    expect(await run(actions.statusAction, { id: ID, status: "deleted" })).toEqual({
      state: { error: "invalid", n: 5 },
    });
  });
});

describe("follow-up date", () => {
  it("a real day, or empty for none; anything else → date", async () => {
    expect(await run(actions.followUpAction, { id: ID, on: "2026-12-14" })).toEqual({
      to: `/admin/leads/${ID}?done=follow_up`,
    });
    expect(rpc()).toHaveBeenLastCalledWith("admin_set_follow_up", { p_id: ID, p_on: "2026-12-14" });
    await run(actions.followUpAction, { id: ID, on: "" });
    expect(rpc()).toHaveBeenLastCalledWith("admin_set_follow_up", { p_id: ID, p_on: null });
    rpc().mockClear();
    for (const on of ["2026-02-30", "14/12/2026", "tomorrow"]) {
      expect(await run(actions.followUpAction, { id: ID, on }), on).toEqual({ state: { error: "date", n: 5 } });
    }
    expect(rpc()).not.toHaveBeenCalled();
  });

  it("before today or over two years ahead (the database's 22023) → date; no such lead → missing", async () => {
    rpc().mockResolvedValue({ data: null, error: { code: "22023", message: "x" } });
    expect(await run(actions.followUpAction, { id: ID, on: "2020-01-01" })).toEqual({ state: { error: "date", n: 5 } });
    rpc().mockResolvedValue({ data: false, error: null });
    expect(await run(actions.followUpAction, { id: ID, on: "" })).toEqual({ state: { error: "missing", n: 5 } });
  });
});

describe("contact log and notes", () => {
  it("a contact with a trimmed note; no note is sent as none; the kind comes back for L6", async () => {
    expect(await run(actions.contactAction, { id: ID, kind: "no_answer", note: "  Rang twice.\r\n " })).toEqual({
      to: `/admin/leads/${ID}?done=contact&kind=no_answer`,
    });
    expect(rpc()).toHaveBeenLastCalledWith("admin_log_contact", {
      p_id: ID,
      p_kind: "no_answer",
      p_note: "Rang twice.",
    });
    await run(actions.contactAction, { id: ID, kind: "spoke", note: "   " });
    expect(rpc()).toHaveBeenLastCalledWith("admin_log_contact", { p_id: ID, p_kind: "spoke", p_note: undefined });
  });

  it("an unknown kind → invalid; a note over 500 → note_long; 'note' is not a contact", async () => {
    expect(await run(actions.contactAction, { id: ID, kind: "note", note: "" })).toEqual({
      state: { error: "invalid", n: 5 },
    });
    expect(await run(actions.contactAction, { id: ID, kind: "spoke", note: "x".repeat(501) })).toEqual({
      state: { error: "note_long", n: 5 },
    });
    expect(rpc()).not.toHaveBeenCalled();
  });

  it("a note: 1 to 2,000 characters after trimming; a CRLF counts as one", async () => {
    expect(await run(actions.noteAction, { id: ID, body: "   " })).toEqual({ state: { error: "note_empty", n: 5 } });
    expect(await run(actions.noteAction, { id: ID, body: "x".repeat(2001) })).toEqual({
      state: { error: "note_long", n: 5 },
    });
    expect(rpc()).not.toHaveBeenCalled();
    const body = `${"x".repeat(1000)}\r\n${"y".repeat(999)}`;
    expect(await run(actions.noteAction, { id: ID, body })).toEqual({ to: `/admin/leads/${ID}?done=note` });
    expect(rpc()).toHaveBeenLastCalledWith("admin_add_note", { p_id: ID, p_body: body.replace("\r\n", "\n") });
  });
});

describe("several leads at once", () => {
  it("status and person in one request, then back to the same page of the table", async () => {
    rpc().mockResolvedValue({ data: { n: 2, notice: null }, error: null });
    const back = "/admin/leads?view=mine&page=2";
    expect(
      await run(actions.bulkAction, { ids: [ID, OTHER], status: "closed", outcome: "no_reply", person: "me", back }),
    ).toEqual({ to: `${back}&done=bulk&n=2` });
    expect(rpc()).toHaveBeenLastCalledWith("admin_bulk_notify", {
      p_ids: [ID, OTHER],
      p_status: "closed",
      p_outcome: "no_reply",
      p_person: ME,
      p_unassign: false,
    });
  });

  it("no one: unassign; only a person: the status is kept", async () => {
    rpc().mockResolvedValue({ data: { n: 1, notice: null }, error: null });
    expect(await run(actions.bulkAction, { ids: [ID], status: "", person: "none" })).toEqual({
      to: "/admin/leads?done=bulk&n=1",
    });
    expect(rpc()).toHaveBeenLastCalledWith("admin_bulk_notify", {
      p_ids: [ID],
      p_status: undefined,
      p_outcome: undefined,
      p_person: undefined,
      p_unassign: true,
    });
  });

  it("refused before the database: nothing chosen, no outcome on Close, none ticked, over 30", async () => {
    expect(await run(actions.bulkAction, { ids: [ID], status: "", person: "" })).toEqual({
      state: { error: "nothing", n: 5 },
    });
    expect(await run(actions.bulkAction, { ids: [ID], status: "closed", person: "" })).toEqual({
      state: { error: "outcome", n: 5 },
    });
    expect(await run(actions.bulkAction, { status: "booked", person: "" })).toEqual({
      state: { error: "invalid", n: 5 },
    });
    const many = Array.from({ length: 31 }, () => crypto.randomUUID());
    expect(await run(actions.bulkAction, { ids: many, status: "booked", person: "" })).toEqual({
      state: { error: "too_many", n: 5 },
    });
    expect(rpc()).not.toHaveBeenCalled();
  });

  it("the way back is only ever the Leads table", async () => {
    rpc().mockResolvedValue({ data: { n: 1, notice: null }, error: null });
    for (const back of [
      "https://evil.test/admin/leads",
      "//evil.test",
      "/admin/audit",
      "/admin/leads/../audit",
      "/admin/leads?<x>",
    ]) {
      expect(await run(actions.bulkAction, { ids: [ID], status: "booked", person: "", back }), back).toEqual({
        to: "/admin/leads?done=bulk&n=1",
      });
    }
  });
});
