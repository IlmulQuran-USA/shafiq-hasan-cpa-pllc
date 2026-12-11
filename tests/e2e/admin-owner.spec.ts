import { test, type Download, type Page } from "@playwright/test";
import { adminText as t, adminUse, expect, GOOD_CODE, signIn, watchCsp } from "./admin-helpers";

test.use(adminUse);
// Whole journeys of several server round trips each.
test.describe.configure({ timeout: 180_000 });

/*
 * Stage 4 (docs/admin-v2-plan.md C6, C7, L2, L4, L10): the owner's delete, export and
 * Audit log download, each in a dialog with a reason where asked and a fresh code when
 * the last one is more than 5 minutes old. staff@example.test is an owner who has just
 * signed in (a fresh code); stale-*@example.test is an owner whose code is 10 minutes
 * old; helper@example.test is staff. Each browser and width deletes its own spare leads
 * (tests/e2e/stubs/supabase-admin.mjs: Spare1 to Spare12, three each).
 */

const o = t.owner;
const PROJECTS = ["chromium-375", "chromium-1440", "webkit-375", "webkit-1440"];
const slot = () => Math.max(0, PROJECTS.indexOf(test.info().project.name));
const spareId = (n: number) => `00000000-0000-4000-8000-${String(100 + n).padStart(12, "0")}`;
const fileText = async (download: Download) =>
  Buffer.concat(await (await download.createReadStream()).toArray()).toString("utf8");

/**
 * The Audit log's entries for one action that contain `text` (other browsers write
 * entries at the same time, so each test looks for its own words).
 */
async function entries(page: Page, action: string, text: string) {
  await page.goto(`/admin/audit?action=${action}`);
  return page.locator(".adm-table:visible tbody tr").filter({ hasText: text });
}

test("delete one lead from its page: a reason, DELETE typed, then the list says so; the log keeps which lead", async ({
  page,
}) => {
  const violations = await watchCsp(page);
  await signIn(page);
  const n = 1 + 3 * slot();
  await page.goto(`/admin/leads/${spareId(n)}`);
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(`Spare${n}`) })).toBeVisible();

  const open = page.getByRole("button", { name: o.delete.button_one });
  await expect(open).toHaveAttribute("data-ready", "");
  await open.click();
  const dialog = page.getByRole("dialog", { name: o.delete.title_one });
  await expect(dialog).toBeVisible();
  // Which lead (its received date), and no code asked: the sign-in's code is fresh.
  await expect(dialog.locator(".adm-picked li")).toHaveCount(1);
  await expect(dialog.getByRole("textbox", { name: t.code.label })).toHaveCount(0);

  // The button stays off until DELETE is typed.
  const confirm = dialog.getByRole("button", { name: o.delete.submit });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(o.delete.confirm_label).fill("delete");
  await expect(confirm).toBeEnabled();

  // A reason too short: refused next to the field, nothing deleted.
  await dialog.getByLabel(o.delete.reason_label).fill("dup");
  await confirm.click();
  await expect(dialog.getByText(o.errors.reason)).toBeVisible();
  await expect(dialog).toBeVisible();

  const reason = `Test entry from our team, ${test.info().project.name}`;
  await dialog.getByLabel(o.delete.reason_label).fill(reason);
  await confirm.click();
  await expect(page).toHaveURL(/\/admin\/leads\?done=deleted&n=1$/);
  await expect(page.getByRole("status").filter({ hasText: t.leads.deleted_one })).toBeVisible();

  // Gone: its page says so.
  await page.goto(`/admin/leads/${spareId(n)}`);
  await expect(page.getByRole("heading", { level: 1, name: t.lead.not_found_title })).toBeVisible();

  // The log: who, which lead (form and received date) and why; never the name.
  const row = await entries(page, "deleted", `Reason: ${reason}`);
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(t.actions.deleted);
  await expect(row).toContainText("Staff One");
  await expect(row).not.toContainText("Spare");
  expect(violations).toEqual([]);
});

test("delete several ticked leads, with a fresh code asked of an owner whose code is old", async ({ page }) => {
  await signIn(page, `stale-${slot()}@example.test`);
  const [a, b] = [2 + 3 * slot(), 3 + 3 * slot()];
  await page.goto("/admin/leads?q=Spare");
  await expect(page.locator("form:visible:has(.adm-table)")).toHaveAttribute("data-ready", "");
  for (const n of [a, b]) await page.getByRole("checkbox", { name: new RegExp(`from Spare${n}( |$)`) }).check();
  const bar = page.getByRole("region", { name: t.leads.bulk.label });
  await expect(bar).toContainText("2 leads selected");
  await bar.getByRole("button", { name: t.leads.bulk.delete }).click();

  const dialog = page.getByRole("dialog", { name: o.delete.title_many.replace("{n}", "2") });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".adm-picked li")).toHaveCount(2);
  // The last code is 10 minutes old: the dialog asks for one.
  const code = dialog.getByRole("textbox", { name: t.code.label });
  await expect(code).toBeVisible();
  await dialog.getByLabel(o.delete.reason_label).fill("Duplicates of an earlier request");
  await dialog.getByLabel(o.delete.confirm_label).fill("DELETE");

  // A wrong code: said next to the field, nothing deleted.
  await code.fill("000000");
  await dialog.getByRole("button", { name: o.delete.submit }).click();
  await expect(dialog.getByText(o.errors.code_wrong)).toBeVisible();

  await code.fill(GOOD_CODE);
  await dialog.getByRole("button", { name: o.delete.submit }).click();
  await expect(page).toHaveURL(/\/admin\/leads\?done=deleted&n=2$/);
  await expect(page.getByRole("status").filter({ hasText: t.leads.deleted_many.replace("{n}", "2") })).toBeVisible();
  await expect(dialog).toBeHidden();
  for (const n of [a, b]) {
    await expect(page.getByRole("link", { name: new RegExp(`from Spare${n}( |$)`) })).toHaveCount(0);
  }
});

test("export (owner): the list's filters, a reason and a fresh code; the file is the CSV; the log has the reason", async ({
  page,
}) => {
  const violations = await watchCsp(page);
  await signIn(page, `stale-${slot()}@example.test`);
  await page.goto("/admin/leads?status=new");

  const open = page.getByRole("button", { name: t.export.button });
  await expect(open).toHaveAttribute("data-ready", "");
  await open.click();
  const dialog = page.getByRole("dialog", { name: o.export.title });
  await expect(dialog).toBeVisible();
  const reason = `Monthly backup ${test.info().project.name}`;
  await dialog.getByLabel(o.export.reason_label).fill(reason);
  await dialog.getByRole("textbox", { name: t.code.label }).fill(GOOD_CODE);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: o.export.submit }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^leads-new-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = await fileText(download);
  expect(csv.startsWith("﻿")).toBe(true);
  // Formula-like cells are still made harmless (D6), and only the filter's status is in it.
  expect(csv).toContain(`"'=HYPERLINK(""http://evil.test"",""Click"")"`);
  for (const line of csv.trimEnd().split("\r\n").slice(1)) expect(line).toContain(`"${t.statuses.new}"`);
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: o.export.done })).toBeVisible();

  // The code was just checked: the next export does not ask again.
  await open.click();
  await expect(dialog.getByLabel(o.export.reason_label)).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: t.code.label })).toHaveCount(0);
  await dialog.getByRole("button", { name: o.cancel }).click();
  await expect(dialog).toBeHidden();

  await expect(await entries(page, "export", `Reason: ${reason}`)).toHaveCount(1);
  expect(violations).toEqual([]);
});

test("the Audit log as a file (owner): the page's filters, with the page's words", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/audit?action=view_list");
  const open = page.getByRole("button", { name: o.audit_export.button });
  await expect(open).toHaveAttribute("data-ready", "");
  await open.click();
  const dialog = page.getByRole("dialog", { name: o.audit_export.title });
  // No reason is asked; the sign-in's code is fresh.
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: o.audit_export.submit }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^audit-log-\d{4}-\d{2}-\d{2}\.csv$/);
  // trimEnd: trim() would also take the byte-order mark off the start.
  const lines = (await fileText(download)).trimEnd().split("\r\n");
  const h = o.audit_export.headers;
  expect(lines[0]).toBe(`﻿"${h.at}","${h.person}","${h.action}","${h.detail}","${h.lead}"`);
  expect(lines.length).toBeGreaterThan(1);
  for (const line of lines.slice(1)) expect(line).toContain(`"${t.actions.view_list}"`);

  // The download is in the log, under its own action (an export of leads stays "export"),
  // and the Action filter offers it.
  await page.goto("/admin/audit?action=audit_downloaded");
  const filter = page.getByLabel(t.audit.action, { exact: true });
  await expect(filter).toHaveValue("audit_downloaded");
  await expect(filter.locator("option:checked")).toHaveText(t.actions.audit_downloaded);
  await expect(
    page.locator(".adm-table:visible tbody tr").filter({ hasText: t.actions.audit_downloaded }).first(),
  ).toBeVisible();
});

test("staff: no delete or export anywhere; a hand-made request is refused", async ({ page }) => {
  await signIn(page, "helper@example.test");
  await expect(page.getByRole("button", { name: t.export.button })).toHaveCount(0);
  await expect(page.locator("form:visible:has(.adm-table)")).toHaveAttribute("data-ready", "");
  await page.getByRole("checkbox", { name: /from Lead7( |$)/ }).check();
  const bar = page.getByRole("region", { name: t.leads.bulk.label });
  await expect(bar).toBeVisible();
  await expect(bar.getByRole("button", { name: t.leads.bulk.delete })).toHaveCount(0);
  await page.goto(`/admin/leads/${spareId(12)}`);
  await expect(page.getByRole("button", { name: o.delete.button_one })).toHaveCount(0);

  // With this signed-in browser's own cookies, as from the admin's own page (both headers).
  const origin = new URL(page.url()).origin;
  for (const url of ["/admin/leads/export", "/admin/audit/export"]) {
    const res = await page.request.post(url, {
      headers: { origin, "sec-fetch-site": "same-origin" },
      multipart: { reason: "A hand-made request here", code: GOOD_CODE },
      maxRedirects: 0,
    });
    expect(res.status(), url).toBe(403);
    expect(await res.json()).toEqual({ error: "refused" });
  }
});

test("another site cannot start an export; signed out it goes to sign in; a GET is never one", async ({
  page,
  playwright,
}) => {
  await signIn(page);
  const forged = await page.request.post("/admin/leads/export", {
    headers: { origin: "https://evil.test" },
    multipart: { reason: "Monthly backup for the firm" },
    maxRedirects: 0,
  });
  expect(forged.status()).toBe(403);
  const request = await playwright.request.newContext({ ...adminUse });
  for (const url of ["/admin/leads/export", "/admin/audit/export"]) {
    const signedOut = await request.post(url, { multipart: {}, maxRedirects: 0 });
    expect(signedOut.status(), url).toBe(303);
    expect(signedOut.headers()["location"]).toMatch(/\/admin\/login$/);
    expect((await page.request.get(url, { maxRedirects: 0 })).status(), url).toBe(405);
  }
  await request.dispose();
});
