import { test } from "@playwright/test";
import { adminText as t, adminUse, expect, openMenu, signIn, watchCsp } from "./admin-helpers";

test.use(adminUse);
test.describe.configure({ timeout: 180_000 });

/*
 * Admin v2, Stage 2: roles, the menu, My activity and the owner's Audit log, in every
 * browser and width. staff@example.test is the owner; helper@example.test is staff
 * (tests/e2e/stubs/supabase-admin.mjs). Every rule is the database's own (Stage 0).
 */

test("owner: the menu shows Leads, My activity and Audit log, the name and the role", async ({ page }) => {
  const violations = await watchCsp(page);
  await signIn(page);
  const menu = await openMenu(page);
  const nav = menu.getByRole("navigation", { name: t.header.nav });
  // Stage 5 adds Team (owners) and Settings (everyone); Stage 6 Visitors (everyone).
  await expect(nav.getByRole("link")).toHaveText([
    t.header.dashboard,
    t.header.leads,
    t.header.visitors,
    t.header.activity,
    t.header.audit,
    t.header.team,
    t.header.settings,
  ]);
  await expect(nav.getByRole("link", { name: t.header.leads })).toHaveAttribute("aria-current", "page");
  // The Dashboard (/admin) is not marked on the other admin pages.
  await expect(nav.getByRole("link", { name: t.header.dashboard })).not.toHaveAttribute("aria-current", "page");
  await expect(menu.locator(".adm-who-name")).toHaveText("Staff One");
  await expect(menu.locator(".adm-who-role")).toHaveText(t.header.roles.owner);
  // The firm's logo opens the public home page in a new tab (owner, 2026-12-18); the
  // Dashboard is the menu's first item (tests/e2e/site-polish.spec.ts).
  const logo = menu.getByRole("link", { name: /home page \(opens in a new tab\)/ });
  await expect(logo).toHaveAttribute("href", "/");
  await expect(logo).toHaveAttribute("target", "_blank");
  expect(violations).toEqual([]);
});

test("staff: no Audit log in the menu, and its address is the not-found page with nothing logged", async ({ page }) => {
  const violations = await watchCsp(page);
  await signIn(page, "helper@example.test");
  const menu = await openMenu(page);
  const nav = menu.getByRole("navigation", { name: t.header.nav });
  await expect(nav.getByRole("link")).toHaveText([
    t.header.dashboard,
    t.header.leads,
    t.header.visitors,
    t.header.activity,
    t.header.settings,
  ]);
  await expect(menu.locator(".adm-who-role")).toHaveText(t.header.roles.staff);
  await expect(page.locator(".adm-menu-item[href='/admin/audit']")).toHaveCount(0);
  await expect(page.locator(".adm-menu-item[href='/admin/team']")).toHaveCount(0);

  await page.goto("/admin/audit");
  await expect(page.getByRole("heading", { level: 1, name: t.not_found.title })).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  // My activity shows no "viewed the audit log": the refused page read nothing.
  await page.goto("/admin/activity");
  await expect(page.getByRole("heading", { level: 1, name: t.activity.title })).toBeVisible();
  await expect(page.getByRole("table")).not.toContainText(t.actions.view_audit);
  expect(violations).toEqual([]);
});

test("My activity: only my own rows, newest first, and the view itself is logged", async ({ page }) => {
  await signIn(page, "helper@example.test");
  // One lead opened, so there is a row of my own to find.
  await page.getByRole("link", { name: /from Lead1( |$)/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Lead1");
  await (await openMenu(page)).getByRole("link", { name: t.header.activity }).click();
  await expect(page).toHaveURL(/\/admin\/activity$/);
  await expect(page.getByRole("heading", { level: 1, name: t.activity.title })).toBeVisible();
  const log = page.getByRole("table");
  // Admin v3 C: each day starts with a heading row; the newest line follows it.
  await expect(log.locator("tbody tr:not(.adm-day-row)").first()).toContainText(t.actions.view_activity);
  await expect(log).toContainText(t.actions.view_lead);
  await expect(log).toContainText(t.actions.view_list);
  // No person column: every row is mine. Another person's rows (the owner's audit views) never show.
  await expect(log.getByRole("columnheader")).toHaveText([
    t.activity.columns.at,
    t.activity.columns.action,
    t.activity.columns.detail,
    t.activity.columns.lead,
  ]);
  await expect(log).not.toContainText(t.actions.view_audit);
});

test("owner: the log's filters, the chain check, and an unknown filter value ignored", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/audit");
  // The chain is checked only when asked (it reads the whole log).
  await page.getByRole("link", { name: t.audit.check }).click();
  await expect(page).toHaveURL(/\/admin\/audit\?check=1$/);
  // Both chains (Stage 3): the log, then the notes.
  // The sentences from content/admin.json, with {n} any count.
  const sentence = (text: string) =>
    new RegExp(`^${text.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace("{n}", "[\\d,]+")}`);
  await expect(page.locator(".adm-chain").first()).toHaveText(sentence(t.audit.chain_ok));
  await expect(page.locator(".adm-chain").nth(1)).toHaveText(sentence(t.audit.notes_ok));
  await page.goto("/admin/audit");

  // "Compare a fingerprint" (Stage 8): an entry that exists, a note that does not; the lookup is logged.
  const compare = page.locator(".adm-compare");
  await compare.getByLabel(t.audit.compare_entry).fill("1");
  await compare.getByLabel(t.audit.compare_note).fill("999999");
  await compare.getByRole("button", { name: t.audit.compare_show }).click();
  await expect(page).toHaveURL(/\/admin\/audit\?(.*&)?entry=1&note=999999(&|$)/);
  const compared = page.locator(".adm-compared");
  await expect(compared).toContainText(/Fingerprint of entry 1: [0-9a-f]{64}\./);
  await expect(compared).toContainText(t.audit.compare_note_missing.replace("{seq}", "999,999"));
  // The page reads the log before it logs the lookup: the row is there on the next load.
  await page.goto("/admin/audit");
  await expect(page.getByRole("table")).toContainText("compared entry 1 and note 999999");
  // A value that is not a whole number from 1: refused before anything is read.
  await page.goto("/admin/audit?entry=0");
  await expect(compare.getByText(t.audit.compare_bad)).toBeVisible();
  await expect(page.locator(".adm-compared")).toHaveCount(0);
  await page.goto("/admin/audit");

  await page.getByLabel(t.audit.action).selectOption({ label: t.actions.view_list });
  await page.getByRole("button", { name: t.audit.apply }).click();
  await expect(page).toHaveURL(/\/admin\/audit\?(.*&)?action=view_list(&|$)/);
  // Each entry's action is its row header; the day headings (rowgroup headers) are left out.
  const actions = page.getByRole("table").locator("tbody tr:not(.adm-day-row)").getByRole("rowheader");
  await expect(actions.first()).toHaveText(t.actions.view_list);
  expect(new Set(await actions.allTextContents())).toEqual(new Set([t.actions.view_list]));
  await expect(page.getByRole("link", { name: t.audit.clear })).toBeVisible();

  // Dates the wrong way round: refused before anything is read, with the reason.
  await page.goto("/admin/audit?from=2026-12-10&to=2026-12-01");
  await expect(page.getByText(t.audit.bad_dates)).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);

  // A made-up action or person is ignored (all rows), never sent to the database as is.
  await page.goto("/admin/audit?action=drop_table&person=not-a-uuid&page=-3");
  await expect(page.getByRole("heading", { level: 1, name: t.audit.title })).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByLabel(t.audit.action)).toHaveValue("");
});

test("/admin goes to the leads and keeps an old link's filter", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin?status=new&page=2");
  await expect(page).toHaveURL(/\/admin\/leads\?status=new&page=2$/);
  await expect(page.getByRole("heading", { level: 1, name: t.leads.title })).toBeVisible();
});
