import { readFileSync } from "node:fs";
import path from "node:path";
import { test, type Page } from "@playwright/test";
import { adminText as t, adminUse, expect, signIn } from "./admin-helpers";

test.use(adminUse);
test.describe.configure({ timeout: 180_000 });

/*
 * rate-since-counting: leads are compared with visitors only over the days the visit
 * counter was on. The stand-in holds visits for the last 330 days (tests/e2e/stubs/
 * supabase-admin.mjs), so "12 months" began before the counter (partial) and "30 days"
 * was counted in full. Before this change the 12 months' card divided the leads of 365
 * days by the visitors of 330.
 */

const counterOn =
  JSON.parse(readFileSync(path.join(process.cwd(), "content/site.json"), "utf8")).analytics.visit_counter === "on";
test.skip(!counterOn, "the counter is off in this build");

const d = t.dashboard;
const v = t.visitors;
const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", dateStyle: "medium" });
/** The stand-in's first counted day (today in Central time, less 329 days), as the admin writes it. */
function firstCounted() {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  const day = new Date(`${today}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 329);
  return DAY.format(day);
}
const num = (s: string) => Number(s.replace(/,/g, ""));
const per100 = (leads: number, of: number) => ((leads / of) * 100).toLocaleString("en-US", { maximumFractionDigits: 1 });
const shot = (page: Page, name: string) =>
  page.screenshot({ path: test.info().outputPath(`${name}-${page.viewportSize()!.width}.png`), fullPage: true });

test("Dashboard: 12 months began before the counter, so leads per 100 visitors uses the counted days and says since when", async ({
  page,
}) => {
  await signIn(page);
  const tile = page.locator(".adm-metric").filter({ has: page.locator(".adm-metric-label").getByText(d.cards.per100, { exact: true }) });
  const funnel = page.getByRole("region", { name: d.charts.funnel.title });
  const leadsStep = funnel
    .locator(".adm-funnel-step")
    .filter({ has: page.locator(".adm-funnel-name").getByText(d.charts.funnel.leads, { exact: true }) });

  // 30 days, counted in full: as before this change.
  await page.goto("/admin");
  const help30 = (await tile.locator(".adm-metric-help").textContent())!;
  expect(help30).toMatch(/^[\d,]+ leads? from [\d,]+ visitors?$/);
  const [l30, p30] = help30.match(/[\d,]+/g)!.map(num);
  await expect(tile.locator(".adm-metric-value")).toHaveText(per100(l30, p30));
  await expect(leadsStep.locator(".adm-funnel-share")).toHaveText(/of the step before$/);
  await expect(funnel.locator(".adm-card-foot")).toHaveText(d.charts.funnel.note);

  // 12 months: only the days since the first counted one.
  await page.goto("/admin?range=365");
  const since = firstCounted();
  const help = (await tile.locator(".adm-metric-help").textContent())!;
  expect(help).toMatch(new RegExp(`^[\\d,]+ leads? from [\\d,]+ visitors? since ${since}, when counting began$`));
  const [leads, people] = help.match(/[\d,]+/g)!.map(num);
  await expect(tile.locator(".adm-metric-value")).toHaveText(per100(leads, people));
  // The days before were not counted: nothing to compare.
  await expect(tile.locator(".adm-metric-change")).toContainText(d.cards.no_compare_range);
  // The funnel: Leads has no share of the step before; the note says why.
  await expect(funnel.locator(".adm-card-foot")).toHaveText(
    `${d.charts.funnel.note} ${d.charts.funnel.since_note.replace("{day}", since)}`,
  );
  await expect(leadsStep).toHaveCount(1);
  await expect(leadsStep.locator(".adm-funnel-share")).toHaveCount(0);
  console.log(`dashboard 12 months: ${help}; value ${await tile.locator(".adm-metric-value").textContent()}`);
  console.log(`dashboard 30 days: ${help30}; value ${per100(l30, p30)}`);
  await shot(page, "rate-since-dashboard-365");
});

test("Visitors: 12 months began before the counter, so leads per 100 visits uses the counted days and says since when", async ({
  page,
}) => {
  await signIn(page);
  const stat = page.locator(".adm-stat").filter({ has: page.locator("dt").getByText(v.stats.leads, { exact: true }) });

  await page.goto("/admin/visitors");
  const hint30 = (await stat.locator(".adm-stat-hint").textContent())!;
  expect(hint30).toMatch(/^[\d,]+ leads? \(spam not counted\) from [\d,]+ visits?\.$/);
  const [l30, v30] = hint30.match(/[\d,]+/g)!.map(num);
  await expect(stat.locator(".adm-stat-value")).toHaveText(per100(l30, v30));

  await page.goto("/admin/visitors?range=365");
  const since = firstCounted();
  const hint = (await stat.locator(".adm-stat-hint").textContent())!;
  expect(hint).toMatch(
    new RegExp(`^[\\d,]+ leads? \\(spam not counted\\) from [\\d,]+ visits? since ${since}, when counting began\\.$`),
  );
  const [leads, visits] = hint.match(/[\d,]+/g)!.map(num);
  await expect(stat.locator(".adm-stat-value")).toHaveText(per100(leads, visits));
  console.log(`visitors 12 months: ${hint}; value ${await stat.locator(".adm-stat-value").textContent()}`);
  console.log(`visitors 30 days: ${hint30}; value ${per100(l30, v30)}`);
  await shot(page, "rate-since-visitors-365");
});
