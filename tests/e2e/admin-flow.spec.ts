import { test } from "@playwright/test";
import { adminText as t, adminUse, expect, signIn, watchCsp } from "./admin-helpers";

test.use(adminUse);
// Whole journeys of several server round trips each.
test.describe.configure({ timeout: 120_000 });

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
  await expect(page.getByRole("status")).toHaveText(t.sign_in.notices["signed-out"]);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect(violations).toEqual([]);
});
