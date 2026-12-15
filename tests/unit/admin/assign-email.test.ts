import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/*
 * The assignment email (after v2, docs/admin-v2-plan.md P3), the app's side: the notice
 * as read, the email's words (no lead details), and the actions: one email per action,
 * none for "I'll take it" or nobody (the database sends no notice then), the change
 * kept when the email fails, and one line on the screen. Resend is a stand-in here.
 */

const send = vi.fn();
const resendKeys: string[] = [];
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
    constructor(key: string) {
      resendKeys.push(key);
    }
  },
}));
const ME = crypto.randomUUID();
const staff = { supabase: { rpc: vi.fn() }, userId: ME };
vi.mock("@/lib/admin/guard", () => ({ staffOrNull: async () => staff }));
class Redirected extends Error {
  constructor(readonly to: string) {
    super(to);
  }
}
// The Server Action's request headers (next/headers); none unless a test sets them.
let requestHeaders: Headers | null = null;
vi.mock("next/headers", () => ({
  headers: async () => {
    if (!requestHeaders) throw new Error("outside a request");
    return requestHeaders;
  },
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirected(to);
  },
}));

const { assignEmail, linkBase, linkHosts, memberHost, readNotice } = await import("@/lib/admin/assign-email");
const { assignAction, bulkAction } = await import("@/actions/admin-leads");
const { adminText } = await import("@/lib/admin/text");

const ID = crypto.randomUUID();
const OTHER = crypto.randomUUID();
const MATE_ADDRESS = "mate@example.test";
const notice = (count: number, lead: string | null = null) => ({ email: MATE_ADDRESS, by: "Staff Two", count, lead });

type Action = (prev: { n: number } | null, form: FormData) => Promise<unknown>;
async function run(action: Action, fields: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const one of [v].flat()) f.append(k, one);
  try {
    return { state: await action({ n: 1 }, f) };
  } catch (e) {
    if (e instanceof Redirected) return { to: e.to };
    throw e;
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  resendKeys.length = 0;
  requestHeaders = null;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("RESEND_API_KEY", "stand-in-resend-key");
  vi.stubEnv("LEADS_FROM_EMAIL", "Website <leads@example.test>");
  send.mockResolvedValue({ data: { id: "stand-in" }, error: null });
});

describe("the notice and the email's words", () => {
  it("a notice is read only when it is one", () => {
    expect(readNotice({ n: 1, notice: notice(1, ID) })).toEqual(notice(1, ID));
    expect(readNotice({ n: 3, notice: notice(3) })).toEqual(notice(3));
    // A lead id only for one lead.
    expect(readNotice({ n: 2, notice: notice(2, ID) })).toEqual(notice(2));
    for (const bad of [
      null,
      true,
      2,
      { n: 1, notice: null },
      { n: 1, notice: { ...notice(1), email: "nobody" } },
      { n: 1, notice: { ...notice(1), count: 0 } },
      { n: 1, notice: { ...notice(1), lead: "1; drop" } },
    ]) {
      expect(readNotice(bad)).toBeNull();
    }
  });

  it("one lead: its page; several: My leads; the giver's name, the count, no lead details", () => {
    const one = assignEmail(notice(1, ID));
    expect(one.subject).toBe(adminText.assign_email.subject_one);
    expect(one.text).toContain(`Staff Two gave you a lead in the Shafiq Hasan CPA P.L.L.C. admin.`);
    expect(one.text).toContain(`Open it: https://www.shafiqhasancpa.com/admin/leads/${ID}`);
    const many = assignEmail(notice(12));
    expect(many.subject).toBe("12 leads were given to you");
    expect(many.text).toContain("Staff Two gave you 12 leads");
    expect(many.text).toContain("See them under My leads: https://www.shafiqhasancpa.com/admin/leads?view=mine");
    for (const m of [one, many]) {
      expect(m.text).toContain(adminText.assign_email.privacy);
      // No address (of the person or anyone) in the email's words.
      expect(`${m.subject}\n${m.text}`).not.toContain("@");
    }
    // A name with a line break stays on one line.
    expect(assignEmail({ ...notice(1, ID), by: "Staff\r\nBcc: x" }).text.split("\n")[0]).toBe(
      "Staff Bcc: x gave you a lead in the Shafiq Hasan CPA P.L.L.C. admin.",
    );
  });
});

describe("the actions: one email per action, the change kept whatever happens to it", () => {
  it("one lead given to another member: one email to their address, from LEADS_FROM_EMAIL, with the Resend key", async () => {
    staff.supabase.rpc.mockResolvedValue({ data: { n: 1, notice: notice(1, ID) }, error: null });
    expect(await run(assignAction, { id: ID, person: OTHER })).toEqual({ to: `/admin/leads/${ID}?done=assigned` });
    expect(staff.supabase.rpc).toHaveBeenCalledWith("admin_assign_notify", { p_ids: [ID], p_person: OTHER });
    expect(send).toHaveBeenCalledTimes(1);
    const [email] = send.mock.calls[0];
    expect(email).toMatchObject({ from: "Website <leads@example.test>", to: [MATE_ADDRESS] });
    expect(resendKeys).toEqual(["stand-in-resend-key"]);
  });

  it("I'll take it, nobody, or no notice from the database: no email", async () => {
    staff.supabase.rpc.mockResolvedValue({ data: { n: 1, notice: null }, error: null });
    for (const person of ["me", "", OTHER]) {
      expect(await run(assignAction, { id: ID, person })).toEqual({ to: `/admin/leads/${ID}?done=assigned` });
    }
    expect(send).not.toHaveBeenCalled();
  });

  it("several leads: one email; the count and the page as before", async () => {
    staff.supabase.rpc.mockResolvedValue({ data: { n: 3, notice: notice(3) }, error: null });
    const back = "/admin/leads?page=2";
    expect(await run(bulkAction, { ids: [ID, OTHER, crypto.randomUUID()], status: "", person: OTHER, back })).toEqual({
      to: `${back}&done=bulk&n=3`,
    });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("the email fails (Resend refuses, throws, or is not configured): saved, and the page says so in one line", async () => {
    staff.supabase.rpc.mockResolvedValue({ data: { n: 1, notice: notice(1, ID) }, error: null });
    send.mockResolvedValueOnce({ data: null, error: { name: "rate_limit_exceeded", message: MATE_ADDRESS } });
    expect(await run(assignAction, { id: ID, person: OTHER })).toEqual({
      to: `/admin/leads/${ID}?done=assigned&mail=failed`,
    });
    send.mockRejectedValueOnce(Object.assign(new Error(MATE_ADDRESS), { name: "TimeoutError" }));
    expect(await run(assignAction, { id: ID, person: OTHER })).toEqual({
      to: `/admin/leads/${ID}?done=assigned&mail=failed`,
    });
    vi.stubEnv("RESEND_API_KEY", "");
    staff.supabase.rpc.mockResolvedValue({ data: { n: 2, notice: notice(2) }, error: null });
    expect(await run(bulkAction, { ids: [ID, OTHER], status: "", person: OTHER })).toEqual({
      to: "/admin/leads?done=bulk&n=2&mail=failed",
    });
    // Codes only: never the address, a name or the email's words.
    expect(vi.mocked(console.warn).mock.calls.map((c) => String(c[0]))).toEqual([
      "[admin] assignment email failed (resend:rate_limit_exceeded)",
      "[admin] assignment email failed (resend-exception:TimeoutError)",
      "[admin] assignment email not configured (missing variable)",
    ]);
  });

  it("a refused assignment sends nothing", async () => {
    staff.supabase.rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "x" } });
    expect(await run(assignAction, { id: ID, person: OTHER })).toEqual({ state: { error: "member", n: 2 } });
    expect(send).not.toHaveBeenCalled();
  });
});

describe("before the owner pushes the migration (the new functions are missing)", () => {
  it("the same change through admin_assign or admin_bulk, as before, and no email", async () => {
    const missing = { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
    staff.supabase.rpc.mockImplementation(async (fn: string) =>
      fn.endsWith("_notify") ? missing : { data: fn === "admin_bulk" ? 2 : 1, error: null },
    );
    expect(await run(assignAction, { id: ID, person: OTHER })).toEqual({ to: `/admin/leads/${ID}?done=assigned` });
    expect(staff.supabase.rpc).toHaveBeenLastCalledWith("admin_assign", { p_ids: [ID], p_person: OTHER });
    expect(await run(bulkAction, { ids: [ID, OTHER], status: "", person: OTHER })).toEqual({
      to: "/admin/leads?done=bulk&n=2",
    });
    expect(staff.supabase.rpc).toHaveBeenLastCalledWith("admin_bulk", {
      p_ids: [ID, OTHER],
      p_status: undefined,
      p_outcome: undefined,
      p_person: OTHER,
      p_unassign: false,
    });
    expect(send).not.toHaveBeenCalled();
    // Any other refusal of the new function is not retried with the old one.
    staff.supabase.rpc.mockReset();
    staff.supabase.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "x" } });
    expect(await run(assignAction, { id: ID, person: OTHER })).toEqual({ state: { error: "unavailable", n: 2 } });
    expect(staff.supabase.rpc).toHaveBeenCalledTimes(1);
  });
});

describe("the link's address: the member's own, only when it is one of the site's hosts", () => {
  const SITE = "https://www.shafiqhasancpa.com";
  const signedInAt = (origin: string, host = new URL(origin).host) =>
    new Headers({ "sec-fetch-site": "same-origin", origin, host });

  it("an accepted host: the site's own (with or without www), or the production host Vercel sets", () => {
    expect(linkHosts()).toEqual(["www.shafiqhasancpa.com", "shafiqhasancpa.com"]);
    expect(linkBase("shafiqhasancpa.com")).toBe("https://shafiqhasancpa.com");
    expect(linkBase("WWW.ShafiqHasanCPA.com")).toBe("https://www.shafiqhasancpa.com");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "shafiq-hasan-cpa.vercel.app");
    expect(linkHosts()).toEqual(["www.shafiqhasancpa.com", "shafiqhasancpa.com", "shafiq-hasan-cpa.vercel.app"]);
    expect(linkBase(memberHost(signedInAt("https://shafiq-hasan-cpa.vercel.app")))).toBe(
      "https://shafiq-hasan-cpa.vercel.app",
    );
    expect(assignEmail(notice(1, ID), linkBase("shafiq-hasan-cpa.vercel.app")).text).toContain(
      `Open it: https://shafiq-hasan-cpa.vercel.app/admin/leads/${ID}`,
    );
  });

  it("a host that is not accepted: the address from content/site.json", () => {
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "https://not-a-host-name/");
    for (const host of [
      "evil.test",
      "www.shafiqhasancpa.com.evil.test",
      "www.shafiqhasancpa.com:8443",
      "127.0.0.1:3443",
      "not-a-host-name",
      "preview-abc123.vercel.app",
    ]) {
      expect(linkBase(host), host).toBe(SITE);
    }
    // Headers that fail the origin check give no host at all, even an accepted one.
    expect(memberHost(signedInAt("https://evil.test", "www.shafiqhasancpa.com"))).toBeNull();
    expect(memberHost(new Headers({ origin: SITE, host: "www.shafiqhasancpa.com" }))).toBeNull();
    expect(
      memberHost(new Headers({ "sec-fetch-site": "cross-site", origin: SITE, host: "www.shafiqhasancpa.com" })),
    ).toBeNull();
  });

  it("no host: the address from content/site.json", () => {
    for (const host of [null, undefined, "", "  "]) expect(linkBase(host)).toBe(SITE);
    expect(memberHost(new Headers())).toBeNull();
    expect(assignEmail(notice(2)).text).toContain(`See them under My leads: ${SITE}/admin/leads?view=mine`);
  });

  it("the action: the member's accepted host in the email; any other host, or none, gives site.json's", async () => {
    staff.supabase.rpc.mockResolvedValue({ data: { n: 1, notice: notice(1, ID) }, error: null });
    const linkSent = () => String(send.mock.lastCall?.[0]?.text).match(/Open it: (\S+)/)?.[1];

    requestHeaders = signedInAt("https://shafiqhasancpa.com");
    await run(assignAction, { id: ID, person: OTHER });
    expect(linkSent()).toBe(`https://shafiqhasancpa.com/admin/leads/${ID}`);

    requestHeaders = signedInAt("https://evil.test");
    await run(assignAction, { id: ID, person: OTHER });
    expect(linkSent()).toBe(`${SITE}/admin/leads/${ID}`);

    requestHeaders = null;
    expect(await run(assignAction, { id: ID, person: OTHER })).toEqual({ to: `/admin/leads/${ID}?done=assigned` });
    expect(linkSent()).toBe(`${SITE}/admin/leads/${ID}`);
    expect(send).toHaveBeenCalledTimes(3);
  });
});
