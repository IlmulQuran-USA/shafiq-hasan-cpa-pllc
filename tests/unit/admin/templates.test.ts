import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/*
 * Note templates (docs/admin-v2-plan.md P2), the app's side: the limits as the database
 * has them, the list as it comes back, and the three Settings actions. The database's
 * side is in tests/db/note-templates.test.ts.
 */

const rpc = vi.fn();
const base = { supabase: { rpc }, userId: crypto.randomUUID(), aal: "aal2", hasFactor: true, policy: "required" };
const owner = { ...base, role: "owner" };
const staffOrNull = vi.fn();
vi.mock("@/lib/admin/guard", () => ({ staffOrNull: () => staffOrNull() }));
const requestHeaders = new Map<string, string>();
vi.mock("next/headers", () => ({
  headers: async () => ({ get: (k: string) => requestHeaders.get(k) ?? null }),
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

const { addTemplateAction, changeTemplateAction, removeTemplateAction } = await import("@/actions/templates");
const { readTemplates, templateProblem, templateText, TEMPLATE_BODY_MAX, TEMPLATE_TITLE_MAX, TEMPLATES_MAX } =
  await import("@/lib/admin/templates");
const { adminText } = await import("@/lib/admin/text");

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
const ID = crypto.randomUUID();

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  requestHeaders.clear();
  requestHeaders.set("sec-fetch-site", "same-origin");
  requestHeaders.set("origin", "https://admin.example.test");
  requestHeaders.set("host", "admin.example.test");
  staffOrNull.mockResolvedValue(owner);
  rpc.mockResolvedValue({ data: ID, error: null });
});

describe("the limits, as the database has them", () => {
  it("60, 500 and 20; counted after line endings and the ends are tidied", () => {
    expect([TEMPLATE_TITLE_MAX, TEMPLATE_BODY_MAX, TEMPLATES_MAX]).toEqual([60, 500, 20]);
    expect(templateText("  a\r\nb\rc  \n")).toBe("a\nb\nc");
    expect(templateProblem(` ${"T".repeat(60)} `, "B".repeat(500))).toBeNull();
    expect(templateProblem("T".repeat(61), "ok")).toBe("template_title");
    expect(templateProblem("   ", "ok")).toBe("template_title");
    expect(templateProblem("Two\nlines", "ok")).toBe("template_title");
    expect(templateProblem("ok", "B".repeat(501))).toBe("template_body");
    expect(templateProblem("ok", " \n ")).toBe("template_body");
  });

  it("the list is read only when every entry is a template; anything else is null (no picker)", () => {
    const good = [{ id: ID, title: "Booked", body: "Booked a call." }];
    expect(readTemplates(good)).toEqual(good);
    expect(readTemplates([])).toEqual([]);
    for (const bad of [
      null,
      "x",
      [{ id: "1", title: "a", body: "b" }],
      [{ id: ID, title: "", body: "b" }],
      [{ id: ID, title: "a", body: "B".repeat(501) }],
      Array.from({ length: 21 }, () => good[0]),
    ]) {
      expect(readTemplates(bad)).toBeNull();
    }
    // Only the three fields go on to the page.
    expect(readTemplates([{ ...good[0], extra: "no" }])).toEqual(good);
  });

  it("every action and screen text is in content/admin.json", () => {
    const a = adminText.actions as Record<string, string>;
    for (const k of ["template_added", "template_changed", "template_removed"]) expect(a[k]).toBeTruthy();
    const d = adminText.settings.done as Record<string, string>;
    for (const k of ["template_added", "template_changed", "template_removed"]) expect(d[k]).toBeTruthy();
    expect(Object.keys(adminText.settings.templates.errors).sort()).toEqual(
      ["invalid", "missing", "refused", "template_body", "template_title", "templates_full", "unavailable"].sort(),
    );
    expect(adminText.settings.templates.no_client).toBeTruthy();
    expect(adminText.lead.template).toMatchObject({ label: expect.any(String), use: expect.any(String) });
  });
});

describe("the Settings actions: the owner at aal2 only, no fresh code, the database decides", () => {
  it("add, change, remove: tidied text to the database, then back to Settings with the message", async () => {
    expect(await run(addTemplateAction, { title: " Booked ", body: "Booked a call.\r\n" })).toEqual({
      to: "/admin/settings?done=template_added#adm-templates",
    });
    expect(rpc).toHaveBeenLastCalledWith("settings_add_template", { p_title: "Booked", p_body: "Booked a call." });
    expect(await run(changeTemplateAction, { id: ID, title: "Booked", body: "Booked a call for Monday." })).toEqual({
      to: "/admin/settings?done=template_changed#adm-templates",
    });
    expect(rpc).toHaveBeenLastCalledWith("settings_change_template", {
      p_id: ID,
      p_title: "Booked",
      p_body: "Booked a call for Monday.",
    });
    expect(await run(removeTemplateAction, { id: ID })).toEqual({
      to: "/admin/settings?done=template_removed#adm-templates",
    });
    expect(rpc).toHaveBeenLastCalledWith("settings_remove_template", { p_id: ID });
  });

  it("staff, an owner at aal1, another site's request: refused before the database", async () => {
    for (const who of [
      { ...owner, role: "staff" },
      { ...owner, aal: "aal1" },
    ]) {
      staffOrNull.mockResolvedValue(who);
      expect(await run(addTemplateAction, { title: "a", body: "b" })).toEqual({ state: { error: "refused", n: 2 } });
      expect(await run(changeTemplateAction, { id: ID, title: "a", body: "b" })).toEqual({
        state: { error: "refused", n: 2 },
      });
      expect(await run(removeTemplateAction, { id: ID })).toEqual({ state: { error: "refused", n: 2 } });
    }
    staffOrNull.mockResolvedValue(owner);
    requestHeaders.set("sec-fetch-site", "cross-site");
    requestHeaders.set("origin", "https://elsewhere.example.test");
    expect(await run(addTemplateAction, { title: "a", body: "b" })).toEqual({ state: { error: "refused", n: 2 } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("a signed-out person goes to sign in", async () => {
    staffOrNull.mockResolvedValue(null);
    const out = await run(addTemplateAction, { title: "a", body: "b" });
    expect(out.to).toMatch(/^\/admin\/login/);
  });

  it("a wrong title or text, or no id: told which, nothing sent", async () => {
    expect(await run(addTemplateAction, { title: "T".repeat(61), body: "b" })).toEqual({
      state: { error: "template_title", n: 2 },
    });
    expect(await run(addTemplateAction, { title: "a", body: "" })).toEqual({ state: { error: "template_body", n: 2 } });
    expect(await run(changeTemplateAction, { id: "nope", title: "a", body: "b" })).toEqual({
      state: { error: "missing", n: 2 },
    });
    expect(await run(removeTemplateAction, {})).toEqual({ state: { error: "missing", n: 2 } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("the database's answers in the screen's words; the log line has the code only", async () => {
    for (const [code, problem] of [
      ["AD014", "templates_full"],
      ["P0002", "missing"],
      ["42501", "refused"],
      ["22023", "invalid"],
      ["XX000", "unavailable"],
    ]) {
      rpc.mockResolvedValueOnce({ data: null, error: { code, message: "Booked a call." } });
      expect(await run(addTemplateAction, { title: "Booked", body: "Booked a call." })).toEqual({
        state: { error: problem, n: 2 },
      });
    }
    const lines = vi.mocked(console.warn).mock.calls.map((c) => String(c[0]));
    expect(lines).toEqual([
      "[settings] template add failed (AD014)",
      "[settings] template add failed (P0002)",
      "[settings] template add failed (42501)",
      "[settings] template add failed (22023)",
      "[settings] template add failed (XX000)",
    ]);
  });
});
