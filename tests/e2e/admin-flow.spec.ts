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
  await expect(page.getByText(t.leads.empty_filtered)).toBeVisible();
  await page.goto("/admin/leads?view=mine");
  await expect(page.getByText(t.leads.empty_view)).toBeVisible();
});

test("sign in, work on a lead: person, contact, next business day, note, status with outcome; sign out", async ({
  page,
}) => {
  const violations = await watchCsp(page);
  await signIn(page);
  const done = (text: string) => page.getByRole("status").filter({ hasText: text });

  // 20 a page (Stage 3), a pager, the newest first.
  await expect(page.locator(".adm-table tbody tr")).toHaveCount(20);
  await expect(page.getByRole("navigation", { name: t.leads.pagination })).toBeVisible();

  // The lead with a formula-like name is shown as text, never run.
  await page.getByRole("link", { name: /HYPERLINK/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("HYPERLINK");

  // The four browsers and widths run at once against one stand-in, so each works on a
  // lead of its own (Lead3 to Lead6).
  const run = test.info().project.name;
  const own = 3 + Math.max(0, ["chromium-375", "chromium-1440", "webkit-375", "webkit-1440"].indexOf(run));
  await page.getByRole("link", { name: t.lead.back }).click();
  await page.getByRole("link", { name: new RegExp(`from Lead${own}( |$)`) }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Lead${own}`);

  // Person: one click.
  await page.getByRole("button", { name: t.lead.take }).click();
  await expect(done(t.lead.done.assigned)).toBeVisible();
  await expect(page.getByRole("button", { name: t.lead.take })).toHaveCount(0);
  // Next.js keeps earlier pages hidden in the document for "back", so the lead's own
  // fields are found by their ids and the badges by being visible.
  await expect(page.locator("#adm-person:visible option:checked")).toHaveText("Staff One");

  // A missed call: logged, the lead moves to Contacted, and the next business day is one click.
  await page.getByRole("button", { name: t.lead.kinds.no_answer }).click();
  await expect(done(t.lead.done.contact)).toBeVisible();
  await expect(page.locator(".adm-lead-badges:visible .adm-status")).toHaveText(t.statuses.contacted);
  await page.getByRole("button", { name: /^Follow up next business day/ }).click();
  await expect(done(t.lead.done.follow_up)).toBeVisible();
  expect(await page.locator("#adm-follow-up:visible").inputValue()).toMatch(/^\d{4}-\d{2}-\d{2}$/);

  // A note: added to the timeline with its author.
  await page.locator("#adm-note:visible").fill(`Called back ${run}.`);
  await page.getByRole("button", { name: t.lead.note_save }).click();
  await expect(done(t.lead.done.note)).toBeVisible();
  const timeline = page.locator(".adm-history:visible");
  // The newest note; the newest line of all is this page's own view (checklist 2.15).
  await expect(timeline.locator("li.adm-tl-note").first()).toContainText(`Called back ${run}.`);
  await expect(timeline.locator("li").first()).toContainText(t.actions.view_lead);
  await expect(timeline).toContainText(t.lead.kinds.no_answer);
  expect(await page.locator("#adm-note:visible").inputValue()).toBe("");

  // Closing asks how the lead ended; without an answer nothing is saved. The question
  // appears once the page's script runs, so the test waits for that state first.
  await expect(page.locator("form:visible:has(#adm-status)")).toHaveAttribute("data-ready", "");
  await page.locator("#adm-status:visible").selectOption("closed");
  await page.getByRole("button", { name: t.lead.save_status }).click();
  await expect(page.getByText(t.lead.errors.outcome)).toBeVisible();
  // The choice stays as made: React does not put the field back after the refusal.
  expect(await page.locator("#adm-status:visible").inputValue()).toBe("closed");
  await page.getByRole("radio", { name: t.outcomes.client }).check();
  await page.getByRole("button", { name: t.lead.save_status }).click();
  await expect(done(t.lead.done.status)).toBeVisible();
  await expect(page.locator(".adm-lead-badges:visible")).toContainText(t.outcomes.client);
  // A closed lead is never due.
  await expect(page.locator(".adm-lead-badges:visible .adm-due")).toHaveCount(0);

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

test("leads list: search, views, sorting, page size, and several leads changed at once", async ({ page }) => {
  const violations = await watchCsp(page);
  await signIn(page);
  const run = test.info().project.name;
  // Each browser and width changes two leads of its own (Lead8 and Lead9 to Lead14 and Lead15).
  const i = Math.max(0, ["chromium-375", "chromium-1440", "webkit-375", "webkit-1440"].indexOf(run));
  const [a, b] = [8 + 2 * i, 9 + 2 * i];
  const rows = page.locator(".adm-table tbody tr");

  // Search: by name, email or phone; the search text stays in the box.
  await page.getByLabel(t.leads.search_label).fill(`Lead${a}`);
  await page.getByRole("button", { name: t.leads.search, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`q=Lead${a}`));
  await expect(rows).toHaveCount(1);
  await expect(page.getByText(t.leads.count_one)).toBeVisible();
  await expect(page.getByLabel(t.leads.search_label)).toHaveValue(`Lead${a}`);

  // "Before": Lead1 wrote again from an address an older request used (Lead30).
  await page.goto("/admin/leads?q=lead1%40");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText(t.leads.before);

  // Page size and sorting live in the address.
  await page.goto("/admin/leads");
  await page
    .getByRole("navigation", { name: t.leads.size_label })
    .getByRole("link", { name: "10", exact: true })
    .click();
  await expect(rows).toHaveCount(10);
  // On a desktop the column head sorts; on a phone (cards, no head) the links above them.
  const phone = (page.viewportSize()?.width ?? 1440) < 761;
  if (phone) {
    await page
      .getByRole("navigation", { name: t.leads.sort_by })
      .getByRole("link", { name: t.leads.columns.received })
      .click();
    await expect(page).toHaveURL(/dir=asc/);
  } else {
    await page.getByRole("link", { name: `Sort by ${t.leads.columns.received}` }).click();
    await expect(page).toHaveURL(/dir=asc/);
    await expect(page.getByRole("columnheader", { name: new RegExp(t.leads.columns.received) })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
  }
  await expect(rows.first()).toContainText("Lead30");

  // Two leads ticked: the bar counts them; Booked and "Me" in one request.
  await page.goto("/admin/leads");
  const bar = page.getByRole("region", { name: t.leads.bulk.label });
  await expect(bar).toBeHidden();
  // The bar counts ticks with the page's script: wait until it runs.
  await expect(page.locator("form:visible:has(.adm-table)")).toHaveAttribute("data-ready", "");
  for (const n of [a, b]) await page.getByRole("checkbox", { name: new RegExp(`from Lead${n}( |$)`) }).check();
  await expect(bar).toBeVisible();
  await expect(bar).toContainText("2 leads selected");
  await bar.getByLabel(t.leads.bulk.status).selectOption("booked");
  await bar.getByLabel(t.leads.bulk.person).selectOption("me");
  await bar.getByRole("button", { name: t.leads.bulk.apply }).click();
  await expect(page.getByRole("status").filter({ hasText: "2 leads changed." })).toBeVisible();
  for (const n of [a, b]) {
    const row = rows.filter({ has: page.getByRole("link", { name: new RegExp(`from Lead${n}( |$)`) }) });
    await expect(row).toContainText(t.statuses.booked);
    await expect(row).toContainText("Staff One");
  }

  // My leads: the view holds them.
  await page
    .getByRole("navigation", { name: t.leads.views_label })
    .getByRole("link", { name: t.leads.views.mine })
    .click();
  await expect(page.getByRole("link", { name: new RegExp(`from Lead${a}( |$)`) })).toBeVisible();
  expect(violations).toEqual([]);
});
