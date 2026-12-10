import { test, type Download } from "@playwright/test";
import { readFileSync } from "node:fs";
import { adminText as t, adminUse, expect, openMenu, signIn, watchCsp } from "./admin-helpers";
import { STUB_LOG } from "./form-env";

const stubLog = (): { kind: string; fn?: string; email?: string | null }[] =>
  readFileSync(STUB_LOG, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));

test.use(adminUse);
// Whole journeys of several server round trips each.
test.describe.configure({ timeout: 180_000 });

/*
 * The staff admin from sign-in to a saved change, in every browser and width.
 * Supabase is the test stand-in (tests/e2e/stubs/supabase-admin.mjs).
 */

test("signed out: every admin address leads to the sign-in page; no admin function is called", async ({ page }) => {
  const before = stubLog().length;
  for (const url of ["/admin", "/admin/audit", `/admin/leads/${crypto.randomUUID()}`]) {
    await page.goto(url);
    await expect(page, url).toHaveURL(/\/admin\/login$/);
  }
  const exported = await page.request.post("/admin/leads/export", { multipart: {}, maxRedirects: 0 });
  expect(exported.status()).toBe(303);
  expect(exported.headers()["location"]).toMatch(/\/admin\/login$/);
  // Other browsers run at the same time, signed in; a call with no person is ours.
  const calls = stubLog()
    .slice(before)
    .filter((e) => e.kind === "supabase-rpc" && !e.email && e.fn?.startsWith("admin_"));
  expect(calls).toEqual([]);
});

test("no leads yet: the empty list says so, the export is off, a filter says the same", async ({ page }) => {
  await signIn(page, "empty@example.test");
  await expect(page.getByText(t.leads.empty_all)).toBeVisible();
  await expect(page.locator(".adm-table:visible")).toHaveCount(0);
  await expect(page.getByRole("button", { name: t.export.button })).toBeDisabled();
  await page.goto("/admin/leads?status=new");
  await expect(page.getByText(t.leads.empty_status)).toBeVisible();
});

test("sign in, open a lead, change its status and note, see it in the history, sign out", async ({ page }) => {
  const violations = await watchCsp(page);
  await signIn(page);

  // 25 a page, a pager, the newest first.
  await expect(page.locator(".adm-table tbody tr")).toHaveCount(25);
  await expect(page.getByRole("navigation", { name: t.leads.pagination })).toBeVisible();

  // The lead with a formula-like name is shown as text, never run.
  await page.getByRole("link", { name: /HYPERLINK/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("HYPERLINK");

  // The four browsers and widths run at once against one stand-in, so each edits a lead
  // of its own (Lead3 to Lead6).
  const own =
    3 + Math.max(0, ["chromium-375", "chromium-1440", "webkit-375", "webkit-1440"].indexOf(test.info().project.name));
  await page.getByRole("link", { name: t.lead.back }).click();
  await page.getByRole("link", { name: new RegExp(`from Lead${own}( |$)`) }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Lead${own}`);

  await page.getByLabel(t.lead.status).selectOption("contacted");
  await page.getByLabel(t.lead.note).fill(`Called back ${test.info().project.name}.`);
  await page.getByRole("button", { name: t.lead.save }).click();
  await expect(page.getByRole("status").filter({ hasText: t.lead.saved })).toBeVisible();
  await expect(page.getByLabel(t.lead.note)).toHaveValue(`Called back ${test.info().project.name}.`);
  // The lead viewed before stays hidden in the document (Next.js keeps it for "back").
  await expect(page.locator(".adm-history:visible")).toContainText(t.actions.view_lead);

  await (await openMenu(page)).getByRole("button", { name: t.header.sign_out }).click();
  await expect(page).toHaveURL(/\/admin\/login\?notice=signed-out$/);
  // A full page load: nothing of the leads stays in the document, not even hidden.
  await expect(page.locator(".adm-table, .adm-lead")).toHaveCount(0);
  expect(await page.content()).not.toContain("HYPERLINK");
  await expect(page.getByRole("status")).toHaveText(t.sign_in.notices["signed-out"]);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect(violations).toEqual([]);
});

test("/admin: a plain redirect to the leads, with no page in between; the filters of an old link are kept", async ({
  page,
}) => {
  await signIn(page);
  for (const [from, to] of [
    ["/admin", "/admin/leads"],
    ["/admin?status=new&page=2", "/admin/leads?status=new&page=2"],
  ]) {
    const res = await page.request.get(from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(303);
    const location = new URL(res.headers()["location"] ?? "", adminUse.baseURL);
    expect(location.pathname + location.search, from).toBe(to);
    // No page in between: Next.js sends the target address as plain text, never a document.
    expect(res.headers()["content-type"] ?? "", from).not.toContain("text/html");
    expect(await res.text(), from).not.toMatch(/<(html|meta|body)/i);
    expect(res.headers()["cache-control"], from).toBe("private, no-store");
  }
  // Opened in the browser it lands on the leads.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/leads$/);
  await expect(page.getByRole("heading", { level: 1, name: t.leads.title })).toBeVisible();
});

test("export: a CSV download with formula cells made harmless; another site cannot start one", async ({
  page,
  playwright,
}) => {
  await signIn(page);
  const request = await playwright.request.newContext({ ...adminUse });
  const exportForm = page.locator("form[action='/admin/leads/export']");
  const readCsv = async (download: Download) => {
    expect(download.suggestedFilename()).toMatch(/^leads-\d{4}-\d{2}-\d{2}\.csv$/);
    return Buffer.concat(await (await download.createReadStream()).toArray()).toString("utf8");
  };

  // With the page's script running: fetch, spinner, then the file.
  await expect(exportForm).toHaveAttribute("data-ready", "");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: t.export.button }).click(),
  ]);
  const csv = await readCsv(download);
  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(csv).toContain(`"'=HYPERLINK(""http://evil.test"",""Click"")"`);
  expect(csv).toContain(`"'+1 214 555 0102"`);

  // Before the script has loaded, the same form goes as a plain POST (submit() skips the
  // script's handler): the browser saves the file and stays on the page.
  const [plain] = await Promise.all([
    page.waitForEvent("download"),
    exportForm.evaluate((f: HTMLFormElement) => f.submit()),
  ]);
  // The same file; other tests may change a status or note in between, so the lines are
  // compared by count and the headers and the escaped cells by content.
  const plainCsv = await readCsv(plain);
  const lines = (text: string) => text.split("\r\n");
  expect(lines(plainCsv)).toHaveLength(lines(csv).length);
  expect(lines(plainCsv)[0]).toBe(lines(csv)[0]);
  expect(plainCsv).toContain(`"'=HYPERLINK(""http://evil.test"",""Click"")"`);
  await expect(page).toHaveURL(/\/admin\/leads$/);

  // With this signed-in browser's own cookies, a request that does not come from the
  // admin page itself (another Origin) is refused by the export route.
  const forged = await page.request.post("/admin/leads/export", {
    headers: { origin: "https://evil.test" },
    multipart: {},
    maxRedirects: 0,
  });
  expect(forged.status()).toBe(403);
  // Without a session the proxy sends it to the sign-in page; a GET is never an export.
  const signedOut = await request.post("/admin/leads/export", { multipart: {}, maxRedirects: 0 });
  expect(signedOut.status()).toBe(303);
  expect(signedOut.headers()["location"]).toMatch(/\/admin\/login$/);
  const viaGet = await page.request.get("/admin/leads/export", { maxRedirects: 0 });
  expect(viaGet.status()).toBe(405);
  await request.dispose();
});

// Stage 2 (N-D1): the full log is the owner's; staff@example.test is the owner.
test("audit log (owner): read only, newest first, and looking at it is logged too", async ({ page }) => {
  await signIn(page);
  await (
    await openMenu(page)
  )
    .getByRole("navigation", { name: t.header.nav })
    .getByRole("link", { name: t.header.audit })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: t.audit.title })).toBeVisible();
  await expect(page.locator(".adm-menu-item[href='/admin/audit']").first()).toHaveAttribute("aria-current", "page");
  // The newest row is this visit itself.
  const log = page.getByRole("table");
  await expect(log.getByRole("row").nth(1)).toContainText(t.actions.view_audit);
  await expect(log).toContainText(t.actions.view_list);
  // Nothing to edit: the only form is the filter (a GET that reads), its only button "Show".
  const main = page.getByRole("main");
  await expect(main.locator("form:visible")).toHaveCount(1);
  await expect(main.locator("form:visible")).toHaveAttribute("method", "get");
  await expect(main.locator("button:visible")).toHaveCount(1);
  await expect(main.locator("button:visible")).toHaveText(t.audit.apply);
});
