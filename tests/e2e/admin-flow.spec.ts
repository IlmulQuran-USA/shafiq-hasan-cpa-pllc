import { test } from "@playwright/test";
import { adminText as t, adminUse, expect, signIn, watchCsp } from "./admin-helpers";

test.use(adminUse);
// Whole journeys of several server round trips each.
test.describe.configure({ timeout: 180_000 });

/*
 * The staff admin from sign-in to a saved change, in every browser and width.
 * Supabase is the test stand-in (tests/e2e/stubs/supabase-admin.mjs).
 */

test("signed out: every admin address leads to the sign-in page", async ({ page }) => {
  for (const url of ["/admin", "/admin/audit", `/admin/leads/${crypto.randomUUID()}`]) {
    await page.goto(url);
    await expect(page, url).toHaveURL(/\/admin\/login$/);
  }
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

  await page.getByLabel(t.lead.status).selectOption("contacted");
  await page.getByLabel(t.lead.note).fill(`Called back ${test.info().project.name}.`);
  await page.getByRole("button", { name: t.lead.save }).click();
  await expect(page.getByRole("status").filter({ hasText: t.lead.saved })).toBeVisible();
  await expect(page.getByLabel(t.lead.note)).toHaveValue(`Called back ${test.info().project.name}.`);
  await expect(page.locator(".adm-history")).toContainText(t.actions.view_lead);

  await page.getByRole("button", { name: t.header.sign_out }).click();
  await expect(page).toHaveURL(/\/admin\/login\?notice=signed-out$/);
  // A full page load: nothing of the leads stays in the document, not even hidden.
  await expect(page.locator(".adm-table, .adm-lead")).toHaveCount(0);
  expect(await page.content()).not.toContain("HYPERLINK");
  await expect(page.getByRole("status")).toHaveText(t.sign_in.notices["signed-out"]);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect(violations).toEqual([]);
});

test("export: a CSV download with formula cells made harmless; another site cannot start one", async ({ page, playwright }) => {
  await signIn(page);
  const request = await playwright.request.newContext({ ...adminUse });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: t.export.button }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^leads-\d{4}-\d{2}-\d{2}\.csv$/);
  const file = await (await download.createReadStream()).toArray();
  const csv = Buffer.concat(file).toString("utf8");
  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(csv).toContain(`"'=HYPERLINK(""http://evil.test"",""Click"")"`);
  expect(csv).toContain(`"'+1 214 555 0102"`);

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

test("audit log: read only, newest first, and looking at it is logged too", async ({ page }) => {
  await signIn(page);
  await page.getByRole("navigation", { name: t.header.nav }).getByRole("link", { name: t.header.audit }).click();
  await expect(page.getByRole("heading", { level: 1, name: t.audit.title })).toBeVisible();
  await expect(page.getByRole("link", { name: t.header.audit })).toHaveAttribute("aria-current", "page");
  // The newest row is this visit itself.
  const log = page.getByRole("table");
  await expect(log.getByRole("row").nth(1)).toContainText(t.actions.view_audit);
  await expect(log).toContainText(t.actions.view_list);
  // Nothing to edit: no form, no button in the log.
  await expect(page.getByRole("main").locator("form:visible, button:visible")).toHaveCount(0);
});
