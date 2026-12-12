import { test } from "@playwright/test";
import { adminText as t, adminUse, expect, openMenu, signIn, watchCsp } from "./admin-helpers";

test.use(adminUse);
test.describe.configure({ timeout: 180_000 });

/*
 * Admin v2, Stage 7: the Dashboard at /admin (docs/admin-v2-plan.md C11, F, H, I, L5;
 * checklist A rows 4.1 to 4.8). The stand-in's leads were received around Dec 9 2026 and
 * other tests change them while this runs, so this checks the parts, the links, the
 * filters and the roles; the numbers themselves are checked in tests/db/dashboard.test.ts.
 * staff@example.test is the owner; helper@example.test is staff.
 */

const d = t.dashboard;
const c = d.charts;
const CHARTS = [
  c.leads.title,
  c.form.title,
  c.status.title,
  c.service.title,
  c.heard.title,
  c.visitors.title,
  c.conversion.title,
];

test("owner: cards, needs attention, the seven charts, per person, recent leads; the view is logged", async ({
  page,
}) => {
  const violations = await watchCsp(page);
  await signIn(page);
  await (await openMenu(page)).getByRole("link", { name: t.header.dashboard }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1, name: d.title })).toBeVisible();
  const nav = (await openMenu(page)).getByRole("navigation", { name: t.header.nav });
  await expect(nav.getByRole("link", { name: t.header.dashboard })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");

  // 4.1: six cards, each a number with last week's beside it.
  const cards = page.locator(".adm-stats-6 .adm-stat");
  await expect(cards.locator("dt")).toHaveText([
    d.cards.new,
    d.cards.contacted,
    d.cards.booked,
    d.cards.closed,
    d.cards.spam,
    d.cards.total,
  ]);
  for (const value of await cards.locator(".adm-stat-value").allTextContents()) expect(value).toMatch(/^\d[\d,]*$/);

  // 4.2, 4.3: needs attention, three lists.
  const attention = page.getByRole("region", { name: d.attention.title });
  for (const name of [d.attention.new_late, d.attention.overdue, d.attention.unassigned]) {
    await expect(attention.getByRole("heading", { level: 3, name: new RegExp(`^${name}`) })).toBeVisible();
  }
  // L5 and 4.8.
  await expect(page.getByRole("heading", { level: 2, name: d.first_contact.title })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: d.mine.title })).toBeVisible();

  // 4.4, 4.5: the seven charts, each with its table; server-drawn, no style attribute.
  const charts = page.getByRole("region", { name: c.title });
  await expect(charts.locator(".adm-chart-title")).toHaveText(CHARTS);
  await expect(charts.locator("details.adm-chart-table")).toHaveCount(7);
  await expect(charts.locator("[style]")).toHaveCount(0);
  await expect(charts.locator("script")).toHaveCount(0);

  // 4.6: per person, the owner only; each name opens that person's leads.
  const people = page.getByRole("region", { name: d.people.title });
  await expect(people.locator("tbody th").filter({ hasText: "Helper Two" })).toHaveCount(1);
  await expect(people.getByRole("link", { name: "Helper Two" })).toHaveAttribute("href", /^\/admin\/leads\?person=/);

  // 4.7: the recent leads, newest first, each a link to the lead.
  const recent = page.getByRole("region", { name: d.recent.title });
  const rows = recent.locator("tbody tr");
  expect(await rows.count()).toBeGreaterThan(0);
  expect(await rows.count()).toBeLessThanOrEqual(10);
  await expect(rows.first().locator("th a")).toHaveAttribute("href", /^\/admin\/leads\/[0-9a-f-]{36}$/);

  // Logged by the database, in the person's own activity.
  await page.goto("/admin/activity");
  await expect(page.locator("tbody tr").filter({ hasText: t.actions.view_dashboard }).first()).toBeVisible();
  expect(violations).toEqual([]);
});

test("staff: the same firm-wide Dashboard and their own numbers, without the per-person table", async ({ page }) => {
  const violations = await watchCsp(page);
  await signIn(page, "helper@example.test");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1, name: d.title })).toBeVisible();
  await expect(page.getByRole("region", { name: c.title }).locator(".adm-chart-title")).toHaveText(CHARTS);
  await expect(page.getByRole("heading", { level: 2, name: d.mine.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: d.people.title })).toHaveCount(0);
  expect(violations).toEqual([]);
});

test("H: the range links, a bar that filters the recent leads with a removable chip, links into the Leads list", async ({
  page,
}) => {
  const violations = await watchCsp(page);
  await signIn(page);
  await page.goto("/admin");
  const ranges = page.getByRole("navigation", { name: c.ranges_label });
  await expect(ranges.getByRole("link", { name: c.ranges["30"] })).toHaveAttribute("aria-current", "page");
  await ranges.getByRole("link", { name: c.ranges["365"] }).click();
  await expect(page).toHaveURL(/\/admin\?range=365$/);
  await expect(ranges.getByRole("link", { name: c.ranges["365"] })).toHaveAttribute("aria-current", "page");

  // A bar is a link with its value in its name; it filters the recent leads.
  const forms = page.getByRole("region", { name: c.form.title });
  const callback = forms.getByRole("link", { name: new RegExp(`^${t.forms.callback}: \\d+ leads?$`) });
  await callback.click();
  await expect(page).toHaveURL(/\/admin\?range=365&form=callback#recent$/);
  const recent = page.getByRole("region", { name: d.recent.title });
  const chip = recent.getByRole("link", { name: d.recent.remove.replace("{filter}", t.forms.callback) });
  await expect(chip).toBeVisible();
  for (const form of await recent.locator(`tbody td[data-label="${d.recent.form}"]`).allTextContents()) {
    expect(form).toBe(t.forms.callback);
  }
  await expect(recent.getByRole("link", { name: d.recent.see_all })).toHaveAttribute(
    "href",
    /^\/admin\/leads\?form=callback&from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}$/,
  );
  await chip.click();
  await expect(page).toHaveURL(/\/admin\?range=365$/);
  await expect(page.locator(".adm-chip")).toHaveCount(0);

  // A status bar and a point in time open the Leads list, filtered.
  const status = page.getByRole("region", { name: c.status.title });
  await expect(status.getByRole("link", { name: new RegExp(`^${t.statuses.booked}: `) })).toHaveAttribute(
    "href",
    /^\/admin\/leads\?status=booked&from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}$/,
  );
  const over = page.getByRole("region", { name: c.leads.title });
  const point = over.locator(".adm-chart-pt a").last();
  await expect(point).toHaveAttribute("href", /^\/admin\/leads\?from=\d{4}-\d{2}-01&to=\d{4}-\d{2}-\d{2}$/);
  await expect(point).toHaveAttribute("aria-label", /^\w{3} \d{4}: \d+ leads?$/);

  // The data under a chart, as a table.
  await over.getByText(c.show_table).click();
  const table = over.locator(".adm-chart-table table");
  await expect(table).toBeVisible();
  expect([12, 13]).toContain(await table.locator("tbody tr").count());
  expect(violations).toEqual([]);
});

test("no leads yet: the Dashboard says so", async ({ page }) => {
  await signIn(page, "empty@example.test");
  await page.goto("/admin");
  await expect(page.getByText(d.empty)).toBeVisible();
  await expect(page.locator(".adm-chart")).toHaveCount(0);
});

test("signed out: the Dashboard sends to the sign-in page", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
});
