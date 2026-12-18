import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "@playwright/test";
import { adminText as t, adminUse, expect, openMenu, signIn, watchCsp } from "./admin-helpers";

test.use(adminUse);
test.describe.configure({ timeout: 180_000 });

/*
 * Admin v2, Stage 6: the Visitors page (docs/admin-v2-plan.md C11, F, I). Owner and staff
 * see it; viewing it is logged (view_visitors). The stand-in holds counts for the last
 * 330 days (tests/e2e/stubs/supabase-admin.mjs): the last 7 days are 161 visits, 144
 * people and 366 page views, by country (US first, then CA, BD, GB, IN; the rest
 * unknown). staff@example.test is the owner; helper@example.test is staff.
 */

const v = t.visitors;
const counterOn =
  JSON.parse(readFileSync(path.join(process.cwd(), "content/site.json"), "utf8")).analytics.visit_counter === "on";

test("staff: Visitors from the menu, the chosen period's counts, pages and sources; the view is logged", async ({
  page,
}) => {
  const violations = await watchCsp(page);
  await signIn(page, "helper@example.test");
  await (await openMenu(page)).getByRole("link", { name: t.header.visitors }).click();
  await expect(page).toHaveURL(/\/admin\/visitors$/);
  await expect(page.getByRole("heading", { level: 1, name: v.title })).toBeVisible();
  // While the firm's setting is off, the page says so.
  await expect(page.getByText(v.off)).toHaveCount(counterOn ? 0 : 1);

  const ranges = page.getByRole("navigation", { name: v.ranges_label });
  await expect(ranges.getByRole("link", { name: v.ranges["30"] })).toHaveAttribute("aria-current", "page");
  await ranges.getByRole("link", { name: v.ranges["7"] }).click();
  await expect(page).toHaveURL(/\/admin\/visitors\?range=7$/);
  await expect(ranges.getByRole("link", { name: v.ranges["7"] })).toHaveAttribute("aria-current", "page");

  // The card whose label is exactly this text ("Visits" is also part of "Leads per 100 visits").
  const stat = (name: string) =>
    page.locator(".adm-stat").filter({ has: page.locator("dt").getByText(name, { exact: true }) });
  await expect(stat(v.stats.visits).locator(".adm-stat-value")).toHaveText("161");
  await expect(stat(v.stats.people).locator(".adm-stat-value")).toHaveText("144");
  await expect(stat(v.stats.views).locator(".adm-stat-value")).toHaveText("366");

  const days = page.getByRole("region", { name: v.days.title });
  // CSS locators for rows: on phones the tables become cards (display: block), which
  // WebKit's accessibility tree no longer reports as table rows.
  await expect(days.locator("tbody tr")).toHaveCount(7);
  // The chart's y-axis: 0 and the whole-number ticks between, up to the top.
  const ticks = await days.locator(".adm-area-y span").allTextContents();
  expect(ticks.length).toBe(5);
  expect(ticks.at(-1)).toBe("0");
  expect(ticks.map((v) => Number(v.replace(/,/g, "")))).toEqual(
    [...ticks].map((v) => Number(v.replace(/,/g, ""))).sort((x, y) => y - x),
  );
  const pages = page.getByRole("region", { name: v.pages.title });
  await expect(pages.locator("tbody th").first()).toContainText("Home");
  await expect(pages.locator("tbody th").filter({ hasText: v.pages.other })).toHaveCount(1);
  const sources = page.getByRole("region", { name: v.sources.title });
  await expect(sources.locator("tbody th").first()).toHaveText(v.sources.names.google);
  // By country (Admin v3): the same map and rows as the Dashboard. The stand-in's visitors
  // are mostly in the United States; "Unknown" is always the last row.
  const k = t.dashboard.charts.countries;
  const countries = page.getByRole("region", { name: k.title });
  await expect(countries.locator("svg.adm-map")).toHaveCount(1);
  await expect(countries.locator("svg.adm-map [style]")).toHaveCount(0);
  await expect(countries.getByText(k.note)).toBeVisible();
  await expect(countries.locator(".adm-geo-name").first()).toHaveText("United States");
  await expect(countries.locator(".adm-geo-name").last()).toHaveText(k.unknown);
  // A shaded country is a tab stop; keyboard focus shows its name and numbers.
  const us = countries.locator(".adm-map-pt[aria-label^='United States']");
  await expect(us.locator(".adm-map-tip")).toBeHidden();
  await us.focus();
  await expect(us.locator(".adm-map-tip")).toBeVisible();
  await expect(us.locator(".adm-map-tip")).toHaveText(/^United States: [\d,]+ (person|people), [\d,]+ leads?$/);
  // The chart's x-axis labels never overlap (fewer on a narrow chart).
  await page.goto("/admin/visitors?range=30");
  const labels = page.locator("main .adm-visits-days .adm-chart-svg text.adm-chart-tick:visible");
  await expect(labels.first()).toBeVisible();
  const boxes = await labels.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
  expect(boxes.length).toBeGreaterThan(1);
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].left).toBeGreaterThanOrEqual(boxes[i - 1].right);

  // Logged by the database, with the period, in the person's own activity.
  await page.goto("/admin/activity");
  const row = page.locator("tbody tr").filter({ hasText: t.actions.view_visitors }).first();
  await expect(row).toBeVisible();
  expect(violations).toEqual([]);
});

test("owner: the last 12 months, per month, newest first", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/visitors?range=365");
  await expect(page.getByRole("heading", { level: 2, name: v.days.title_months })).toBeVisible();
  const months = page.getByRole("region", { name: v.days.title_months }).locator("tbody tr");
  // 365 days touch 12 or 13 calendar months; the newest comes first and holds counts.
  expect([12, 13]).toContain(await months.count());
  const thisMonth = new Date().toLocaleDateString("en-US", {
    timeZone: "America/Chicago",
    month: "long",
    year: "numeric",
  });
  await expect(months.first().locator("th")).toHaveText(thisMonth);
  await expect(months.first().locator("td").first()).not.toHaveText("0");
  await expect(months.last().locator("td").first()).toHaveText("0");
});

test("the range switch: the Dashboard's, on the right, its right edge the number cards' right edge; on phones under the note", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/visitors");
  const nav = page.getByRole("navigation", { name: v.ranges_label });
  // The Dashboard's switch: the same classes, the same short names.
  await expect(nav).toHaveClass(/(^| )adm-filter( |$)/);
  await expect(nav).toHaveClass(/(^| )adm-segmented( |$)/);
  await expect(nav).toHaveClass(/(^| )adm-segmented-small( |$)/);
  expect(Object.values(v.ranges)).toEqual(["7 days", "30 days", "90 days", "12 months"]);
  await expect(nav.getByRole("link")).toHaveText(Object.values(v.ranges));

  const width = page.viewportSize()!.width;
  const box = async (l: ReturnType<typeof page.locator>) => (await l.boundingBox())!;
  const note = await box(page.locator(".adm-visits-range .adm-count"));
  const switcher = await box(nav);
  const cards = await box(page.locator(".adm-metrics-4"));
  const links = await nav.getByRole("link").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  // The four buttons on one line, at every width (375 included).
  expect(Math.max(...links) - Math.min(...links)).toBeLessThanOrEqual(0.5);
  // Above the cards, 20px clear of them.
  expect(cards.y - (switcher.y + switcher.height)).toBeCloseTo(20, 0);
  console.log(
    `visitors range at ${width}: switch right ${(switcher.x + switcher.width).toFixed(1)}, cards right ${(cards.x + cards.width).toFixed(1)}, switch left ${switcher.x.toFixed(1)}, note left ${note.x.toFixed(1)}`,
  );
  if (width > 760) {
    // On the note's line, at the right; its right edge is the cards' right edge.
    expect(Math.abs(switcher.x + switcher.width - (cards.x + cards.width))).toBeLessThanOrEqual(1);
    expect(switcher.x).toBeGreaterThan(note.x + note.width);
    expect(note.x).toBeCloseTo(cards.x, 0);
  } else {
    // Stacked: the note, then the switch, both at the cards' left edge.
    expect(switcher.y).toBeGreaterThanOrEqual(note.y + note.height - 1);
    expect(switcher.x).toBeCloseTo(cards.x, 0);
    expect(note.x).toBeCloseTo(cards.x, 0);
  }
  expect(switcher.x + switcher.width).toBeLessThanOrEqual(width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});

test("signed out: the Visitors page sends to the sign-in page", async ({ page }) => {
  await page.goto("/admin/visitors");
  await expect(page).toHaveURL(/\/admin\/login/);
});
