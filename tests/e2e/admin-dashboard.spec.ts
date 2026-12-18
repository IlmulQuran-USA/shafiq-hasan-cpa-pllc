import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "@playwright/test";
import { adminText as t, adminUse, expect, openMenu, signIn, watchCsp } from "./admin-helpers";

test.use(adminUse);
test.describe.configure({ timeout: 180_000 });

/*
 * Admin v2, Stage 7 and its redesign: the Dashboard at /admin (docs/admin-v2-plan.md C11,
 * F, H, I, L5; checklist A rows 4.1 to 4.8; its look in DESIGN.md section 14). The
 * stand-in's leads: Lead1 to Lead30 around Dec 9 2026, and 200 older ones back to January
 * 2026 in every status, form, service and answer (tests/e2e/stubs/supabase-admin.mjs).
 * Other tests change them while this runs, so this checks the parts, the links, the
 * filters and the roles; the numbers themselves are checked in tests/db/dashboard.test.ts.
 * staff@example.test is the owner; helper@example.test is staff.
 */

const d = t.dashboard;
const c = d.charts;
const site = JSON.parse(readFileSync(path.join(process.cwd(), "content/site.json"), "utf8"));
/**
 * The chart cards, in order (Admin v3, docs/admin-v3-plan.md section 2). The visitor
 * charts keep their cards while the counter is off; each then says so in one sentence.
 */
const counterOn = site.analytics.visit_counter === "on";
// The same ten charts, in the order of the admin polish (DESIGN.md section 14): leads, then visits, then the work.
const CHARTS = [
  c.leads.title,
  c.status_donut.title,
  c.service.title,
  c.heard.title,
  c.form.title,
  c.sources.title,
  c.pages.title,
  c.countries.title,
  c.funnel.title,
  c.follow_ups.title,
];
const CARDS = [
  d.cards.new,
  d.cards.contacted,
  d.cards.booked,
  d.cards.closed,
  d.cards.total,
  d.cards.first,
  d.cards.visitors,
  d.cards.per100,
];
const CHANGE = new RegExp(
  [
    d.cards.more_range,
    d.cards.fewer_range,
    d.cards.same_range,
    d.cards.faster_range,
    d.cards.slower_range,
    d.cards.no_compare_range,
  ]
    .map((s) => `^${s.replace("{n}", "[\\d.,]+")}$`)
    .join("|"),
);
const DATES = "from=\\d{4}-\\d{2}-\\d{2}&to=\\d{4}-\\d{2}-\\d{2}";

test("owner: number tiles, the charts, goals, the map, needs attention, per person, recent leads; the view is logged", async ({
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

  // 4.1 (v3): eight number tiles (spam is not one of them), each with its number, its
  // change against the days before as an arrow, a number and a word, and "View list" to its
  // leads of the range; the two visitor tiles have no list, and say so while the counter is off.
  const cards = page.locator(".adm-metrics-8 .adm-metric");
  await expect(cards.locator("dt")).toHaveText(CARDS);
  const values = await cards.locator(".adm-metric-value").allTextContents();
  for (const value of values.slice(0, 5)) expect(value).toMatch(/^\d[\d,]*$/);
  for (const change of await cards.locator(".adm-metric-change").allTextContents()) expect(change).toMatch(CHANGE);
  await expect(cards.locator(".adm-metric-change svg")).toHaveCount(counterOn ? 8 : 6);
  await expect(cards.nth(0).locator(".adm-spark path")).toHaveCount(1);
  for (const i of [6, 7]) {
    await expect(cards.nth(i).getByRole("link")).toHaveCount(0);
    if (counterOn) continue;
    await expect(cards.nth(i).locator(".adm-metric-value")).toHaveText(d.cards.counter_off);
    // The value says the counter is off; no change line repeats it.
    await expect(cards.nth(i).locator(".adm-metric-change")).toHaveCount(0);
  }
  for (const [i, status] of ["new", "contacted", "booked", "closed"].entries()) {
    await expect(cards.nth(i).getByRole("link", { name: new RegExp(`^${d.cards.view_list}`) })).toHaveAttribute(
      "href",
      new RegExp(`^/admin/leads\\?status=${status}&${DATES}$`),
    );
  }
  await expect(cards.nth(4).getByRole("link")).toHaveAttribute("href", new RegExp(`^/admin/leads\\?${DATES}$`));

  // Leads by status: a donut with the total in its centre; every status, spam included,
  // with its count and percent in the legend; each opens its leads.
  const status = page.getByRole("region", { name: c.status_donut.title });
  await expect(status.locator(".adm-donut-total")).toHaveText(/^[\d,]+$/);
  await expect(status.getByRole("link")).toHaveCount(5);
  for (const s of ["new", "contacted", "booked", "closed", "spam"] as const) {
    const row = status.getByRole("link", { name: new RegExp(`^${t.statuses[s]} [\\d,]+ <?\\d+%$`) });
    await expect(row).toHaveAttribute("href", new RegExp(`^/admin/leads\\?status=${s}&${DATES}$`));
  }

  // Goals: three rings, each with its percent (or a dash) and "x of y".
  const goals = page.getByRole("region", { name: c.goals.title });
  await expect(goals.locator(".adm-ring")).toHaveCount(3);
  await expect(goals.locator(".adm-ring-name")).toHaveText([c.goals.replied, c.goals.booked, c.goals.clients]);
  for (const pct of await goals.locator(".adm-ring-pct").allTextContents()) expect(pct).toMatch(/^(\d+%|–)$/);

  // From visit to client: the steps, each with its number; a step of leads opens its list.
  const funnel = page.getByRole("region", { name: c.funnel.title });
  const steps = [
    ...(counterOn ? [c.funnel.visitors] : []),
    c.funnel.leads,
    c.funnel.contacted,
    c.funnel.booked,
    c.funnel.clients,
  ];
  await expect(funnel.locator(".adm-funnel-name")).toHaveText(steps);
  await expect(funnel.locator("a.adm-funnel-link")).toHaveCount(4);
  await expect(funnel.locator("a.adm-funnel-link").first()).toHaveAttribute("href", new RegExp(`^/admin/leads\\?${DATES}$`));

  // When leads arrive: a table of seven weekdays by eight 3-hour blocks, each square numbered.
  const grid = page.getByRole("region", { name: c.grid.title });
  await expect(grid.locator("tbody tr")).toHaveCount(7);
  await expect(grid.locator("tbody td")).toHaveCount(56);
  for (const v of await grid.locator("tbody td").allTextContents()) expect(v).toMatch(/^\d[\d,]*$/);

  // Follow-ups this week: the next seven days, each opening the list by follow-up date.
  const follow = page.getByRole("region", { name: c.follow_ups.title });
  const days = follow.locator("a.adm-col");
  if ((await days.count()) > 0) {
    await expect(days).toHaveCount(7);
    await expect(days.first()).toHaveAttribute("href", "/admin/leads?sort=follow_up&dir=asc");
  } else {
    await expect(follow.getByText(c.follow_ups.empty)).toBeVisible();
  }

  // 4.2, 4.3: needs attention, three rows with a count each, closed until opened.
  const attention = page.getByRole("region", { name: d.attention.title });
  const names = [d.attention.new_late, d.attention.overdue, d.attention.unassigned];
  await expect(attention.locator(".adm-attn-name")).toHaveText(names);
  await expect(attention.locator("details[open]")).toHaveCount(0);

  // L5 and 4.8.
  await expect(page.getByRole("heading", { level: 2, name: d.first_contact.title })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: d.mine.title })).toBeVisible();

  // 4.4, 4.5: the charts, each in its card with its table; server-drawn, no style attribute.
  // The visible Dashboard only: React hides the page shown before a client-side
  // navigation with an inline style (display: none) and keeps it in the document.
  const main = page.locator("main .adm-dash:visible");
  await expect(main.locator(".adm-chart .adm-card-title")).toHaveText(CHARTS);
  // Each card has its table when it shows a chart, and none when it shows only a sentence.
  for (const card of await main.locator(".adm-chart").all()) {
    const sentence = await card.locator(".adm-v3-sentence, .adm-chart-empty").count();
    await expect(card.locator("details.adm-chart-table")).toHaveCount(sentence > 0 ? 0 : 1);
  }
  // The visitor charts have their tables while the counter is on, and none while it is off.
  for (const title of [c.countries.title, c.sources.title, c.pages.title]) {
    await expect(main.getByRole("region", { name: title }).locator("details.adm-chart-table")).toHaveCount(counterOn ? 1 : 0);
  }
  await expect(main.locator("[style]")).toHaveCount(0);
  await expect(main.locator("script")).toHaveCount(0);
  const leads = page.getByRole("region", { name: c.leads.title });
  await expect(leads.locator(".adm-badge")).toHaveText(/^[\d,]+ leads?$/);
  // The visitor charts: the map and the stacked area while the counter is on; one plain
  // sentence in each card while it is off. The country is approximate, and says so.
  const countries = page.getByRole("region", { name: c.countries.title });
  const sources = page.getByRole("region", { name: c.sources.title });
  if (counterOn) {
    await expect(countries.locator("svg.adm-map")).toHaveCount(1);
    await expect(countries.getByText(c.countries.note)).toBeVisible();
    await expect(countries.locator(".adm-geo-row").last().locator(".adm-geo-name")).toHaveText(c.countries.unknown);
    await expect(sources.locator(".adm-stack-area")).toHaveCount(5);
    await expect(sources.locator(".adm-stack-key")).toHaveText(Object.values(c.sources.groups));
  } else {
    for (const card of [countries, sources, page.getByRole("region", { name: c.pages.title })]) {
      await expect(card.locator(".adm-v3-sentence")).toHaveText(c.off_sentence);
    }
    await expect(page.locator("svg.adm-map")).toHaveCount(0);
  }

  // 4.6: per person, the owner only; each name opens that person's leads, and each
  // status segment of their bar opens their leads with that status.
  const people = page.getByRole("region", { name: d.people.title });
  await expect(people.locator(".adm-badge")).toHaveText(d.people.badge);
  await expect(people.locator(".adm-sbar").first()).toBeVisible();
  await expect(people.locator("a.adm-sbar-seg").first()).toHaveAttribute(
    "href",
    /^\/admin\/leads\?status=(new|contacted|booked|closed)&person=[0-9a-f-]{36}$/,
  );
  await expect(people.locator("tbody th").filter({ hasText: "Helper Two" })).toHaveCount(1);
  await expect(people.locator("tbody").getByRole("link", { name: "Helper Two", exact: true })).toHaveAttribute(
    "href",
    /^\/admin\/leads\?person=/,
  );

  // 4.7: the recent leads, newest first, each a link to the lead; "View all leads" in the head.
  const recent = page.getByRole("region", { name: d.recent.title });
  const recentRows = recent.locator("tbody tr");
  expect(await recentRows.count()).toBeGreaterThan(0);
  expect(await recentRows.count()).toBeLessThanOrEqual(10);
  await expect(recentRows.first().locator("th a")).toHaveAttribute("href", /^\/admin\/leads\/[0-9a-f-]{36}$/);
  await expect(recent.getByRole("link", { name: d.recent.view_all })).toHaveAttribute("href", "/admin/leads");
  // A status is a pill: its word in the heading ink, never in the status color.
  const pill = recentRows.first().locator(".adm-status");
  // By role: the page left by the menu click can stay in the document, hidden.
  const heading = await page.getByRole("heading", { level: 1, name: d.title }).evaluate((e) => getComputedStyle(e).color);
  expect(await pill.evaluate((e) => getComputedStyle(e).color)).toBe(heading);
  // The whole row opens the lead: a click on its date goes there.
  const href = await recentRows.first().locator("th a").getAttribute("href");
  // A person clicks where the date is drawn; the row link lies over it (stretched), so the
  // click is made at that point, not on the date element (Playwright would wait on it forever).
  // The mouse clicks inside the viewport, so the row is scrolled into view first.
  const date = recentRows.first().locator(".adm-recent-when");
  await date.scrollIntoViewIfNeeded();
  const when = (await date.boundingBox())!;
  await page.mouse.click(when.x + when.width / 2, when.y + when.height / 2);
  await expect(page).toHaveURL(new RegExp(`${href}$`));

  // Logged by the database, in the person's own activity.
  await page.goto("/admin/activity");
  await expect(page.locator("tbody tr").filter({ hasText: t.actions.view_dashboard }).first()).toBeVisible();
  expect(violations).toEqual([]);
});

test("needs attention: a row opens to at most five names and a link to all of them", async ({ page }) => {
  const violations = await watchCsp(page);
  await signIn(page);
  await page.goto("/admin");
  const attention = page.getByRole("region", { name: d.attention.title });
  // The stand-in's older leads include follow-ups that have passed.
  const overdue = attention.locator("details").filter({ hasText: d.attention.overdue });
  const count = Number((await overdue.locator(".adm-attn-count").textContent())?.replace(/,/g, ""));
  expect(count).toBeGreaterThan(0);
  await overdue.locator("summary").click();
  await expect(overdue).toHaveAttribute("open", "");
  const names = overdue.locator(".adm-attn-list > li");
  expect(await names.count()).toBeGreaterThan(0);
  expect(await names.count()).toBeLessThanOrEqual(5);
  await expect(names.first().getByRole("link")).toHaveAttribute("href", /^\/admin\/leads\/[0-9a-f-]{36}$/);
  await expect(
    overdue.getByRole("link", { name: d.attention.see_all.replace("{n}", count.toLocaleString("en-US")) }),
  ).toHaveAttribute("href", "/admin/leads?view=overdue");
  // A row with nothing in it is a plain row, not a disclosure.
  for (const row of await attention.locator(".adm-attn-zero").all()) {
    await expect(row.locator(".adm-attn-count")).toHaveText("0");
  }
  expect(violations).toEqual([]);
});

test("staff: the same firm-wide Dashboard and their own numbers, without the per-person card", async ({ page }) => {
  const violations = await watchCsp(page);
  await signIn(page, "helper@example.test");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1, name: d.title })).toBeVisible();
  await expect(page.locator("main .adm-dash:visible .adm-chart .adm-card-title")).toHaveText(CHARTS);
  await expect(page.locator(".adm-metrics-8 .adm-metric dt")).toHaveText(CARDS);
  await expect(page.getByRole("heading", { level: 2, name: d.mine.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: d.people.title })).toHaveCount(0);
  expect(violations).toEqual([]);
});

test("H: the range control, a legend entry that filters the recent leads with a removable chip, links into the Leads list", async ({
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

  // The donut's legend: one link a form, with its count and percent; it filters the recent leads.
  const forms = page.getByRole("region", { name: c.form.title });
  await expect(forms.locator(".adm-donut-total")).toHaveText(/^[\d,]+$/);
  const callback = forms.getByRole("link", { name: new RegExp(`^${t.forms.callback} [\\d,]+ <?\\d+%$`) });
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
    new RegExp(`^/admin/leads\\?form=callback&${DATES}$`),
  );
  await chip.click();
  await expect(page).toHaveURL(/\/admin\?range=365$/);
  await expect(page.locator(".adm-chip")).toHaveCount(0);

  // A bar is a link with its value in its name, each in its own color.
  const services = page.getByRole("region", { name: c.service.title });
  const bars = services.locator("a.adm-bar");
  expect(await bars.count()).toBeGreaterThan(1);
  await expect(bars.first()).toHaveAttribute("aria-label", /^.+: [\d,]+ leads?$/);
  await expect(bars.first()).toHaveClass(/adm-tone-cat-/);

  // A column opens the Leads list for its dates; its value shows on hover.
  const over = page.getByRole("region", { name: c.leads.title });
  const column = over.locator("a.adm-col").last();
  await expect(column).toHaveAttribute("href", /^\/admin\/leads\?from=\d{4}-\d{2}-01&to=\d{4}-\d{2}-\d{2}$/);
  await expect(column).toHaveAttribute(
    "aria-label",
    new RegExp(`^\\w{3} \\d{4}: \\d+ leads?; ${c.before_series.replace("{n}", "365")}: \\d+$`),
  );
  // The days before: a line on the same axis, with a legend for the two series.
  await expect(over.locator(".adm-cols-line path")).toHaveCount(1);
  await expect(over.locator(".adm-cols-key li")).toHaveText([c.this_series, c.before_series.replace("{n}", "365")]);
  // Two values on hover: this period's, and the days before (on the line).
  await expect(column.locator(".adm-chart-tip")).toHaveCount(2);
  for (const tip of await column.locator(".adm-chart-tip").all()) await expect(tip).toBeHidden();
  await column.hover();
  for (const tip of await column.locator(".adm-chart-tip").all()) await expect(tip).toBeVisible();

  // The data under a chart, as a table.
  await over.getByText(c.show_table).click();
  const table = over.locator(".adm-chart-table table");
  await expect(table).toBeVisible();
  expect([12, 13]).toContain(await table.locator("tbody tr").count());
  expect(violations).toEqual([]);
});

test("layout: the leads chart fills its card beside Goals, bars largest first, axis labels apart, plain figures beside names", async ({
  page,
}) => {
  // No grow animation, so the bars are measured at their full length.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const violations = await watchCsp(page);
  await signIn(page);
  await page.goto("/admin");
  const main = page.locator("main .adm-dash:visible");
  const width = page.viewportSize()!.width;

  // Leads over time: beside Goals (a wide screen), the card is as tall as Goals and the
  // plot fills it; under the plot only the axis row and "Show as a table" remain.
  const leads = page.getByRole("region", { name: c.leads.title });
  // The page streams in: measure once its parts are shown.
  await expect(leads).toBeVisible();
  await expect(main.locator(".adm-metric")).toHaveCount(8);
  if (width >= 1100) {
    await expect(page.getByRole("region", { name: c.goals.title })).toBeVisible();
    const goals = (await page.getByRole("region", { name: c.goals.title }).boundingBox())!;
    const card = (await leads.boundingBox())!;
    expect(Math.abs(card.height - goals.height)).toBeLessThan(2);
    expect(Math.abs(card.y - goals.y)).toBeLessThan(2);
    const plot = (await leads.locator(".adm-cols-svg").boundingBox())!;
    expect(plot.height).toBeGreaterThanOrEqual(220);
    expect(card.y + card.height - (plot.y + plot.height)).toBeLessThan(120);
  }

  // Nothing scrolls sideways, at any width: the page is no wider than the window.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  // Phones: the number tiles two a row.
  if (width <= 760) {
    const tops = await main.locator(".adm-metric").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
    expect(tops[0]).toBe(tops[1]);
    expect(tops[2]).toBeGreaterThan(tops[1]);
  }

  // A row is one link; only its name looks like one (link colour), the figures beside it
  // are plain. Nothing is underlined at rest; the name takes the underline on hover.
  const decoration = (l: ReturnType<typeof page.locator>) => l.evaluate((e) => getComputedStyle(e).textDecorationLine);
  const colour = (l: ReturnType<typeof page.locator>) => l.evaluate((e) => getComputedStyle(e).color);
  for (const [row, name, value] of [
    [".adm-funnel-link", ".adm-funnel-name", ".adm-funnel-value"],
    [".adm-legend-link", ".adm-legend-name", ".adm-legend-value"],
    [".adm-bar", ".adm-bar-name", ".adm-bar-value"],
  ]) {
    const link = main.locator(`a${row}`).first();
    expect(await decoration(link)).toBe("none");
    expect(await decoration(link.locator(name))).toBe("none");
    expect(await colour(link.locator(name))).not.toBe(await colour(link.locator(value)));
    if (width > 760) {
      await link.hover();
      await expect.poll(() => decoration(link.locator(name))).toBe("underline");
      expect(await decoration(link.locator(value))).toBe("none");
      await page.mouse.move(0, 0);
    }
  }

  // Bars (admin polish 2, item 5): every option of the firm's list. Those with leads come
  // first: largest first, the catch-all option ("Other") and "Not given" last; then the
  // options with none, at 0, in the firm's order, each with the empty track and no link.
  // The table lists the same rows. A bar above zero is at least 12px long.
  for (const [title, options] of [
    [c.service.title, site.forms.labels.service_options],
    [c.heard.title, site.forms.labels.heard_about_options],
  ] as const) {
    const card = page.getByRole("region", { name: title });
    const names = await card.locator(".adm-bar-name").allTextContents();
    const values = (await card.locator(".adm-bar-value").allTextContents()).map((v) => Number(v.replace(/,/g, "")));
    for (const o of options as readonly string[]) expect(names, title).toContain(o);
    // A name outside the firm's list (an option it no longer offers) shows only while it has leads.
    const retired = names.flatMap((x, i) => (!options.includes(x as never) && x !== c.not_given ? [values[i]] : []));
    for (const v of retired) expect(v, title).toBeGreaterThan(0);
    const withLeads = values.findIndex((v) => v === 0);
    const split = withLeads < 0 ? values.length : withLeads;
    expect(values.slice(split).every((v) => v === 0), title).toBe(true);
    const zeroNames = names.slice(split);
    expect(zeroNames, title).toEqual((options as readonly string[]).filter((o) => zeroNames.includes(o)));
    expect(zeroNames, title).not.toContain(c.not_given);
    const group = (name: string) => (name === c.not_given ? 2 : name === options.at(-1) ? 1 : 0);
    const groups = names.slice(0, split).map(group);
    expect(groups).toEqual([...groups].sort((x, y) => x - y));
    const counted = values.slice(0, split).filter((_, i) => groups[i] === 0);
    expect(counted).toEqual([...counted].sort((x, y) => y - x));
    // A bar with leads is a link; one at 0 is not.
    await expect(card.locator("a.adm-bar")).toHaveCount(split);
    await expect(card.locator("div.adm-bar")).toHaveCount(names.length - split);
    // A bar at 0 does not look like a link: its name is not in the link color.
    if (names.length > split) {
      const linkColor = await card.locator("a.adm-bar .adm-bar-name").first().evaluate((e) => getComputedStyle(e).color);
      expect(await card.locator("div.adm-bar .adm-bar-name").first().evaluate((e) => getComputedStyle(e).color)).not.toBe(linkColor);
    }
    // The rows spread over the card: the first starts at the top of the chart, the last ends at its foot.
    const spread = await card.locator(".adm-bars").evaluate((ol) => {
      const body = ol.parentElement!.getBoundingClientRect();
      const items = [...ol.children].map((li) => li.getBoundingClientRect());
      return { top: items[0].top - body.top, foot: body.bottom - items.at(-1)!.bottom };
    });
    expect(spread.top).toBeLessThanOrEqual(1);
    expect(spread.foot).toBeLessThanOrEqual(1);
    await card.getByText(c.show_table).click();
    await expect(card.locator(".adm-chart-table tbody tr")).toHaveCount(names.length);
    for (const [i, bar] of (await card.locator(".adm-bar-svg").all()).entries()) {
      if (values[i] === 0) continue;
      const fills = await bar
        .locator(".adm-bar-fill")
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
      expect(Math.max(...fills)).toBeGreaterThanOrEqual(12);
    }
  }

  // The x-axis labels never overlap, at any width and range, in every column chart.
  for (const range of ["30", "90", "365"]) {
    await page.goto(`/admin?range=${range}`);
    const charts = page.locator("main .adm-dash:visible .adm-cols");
    // The charts stream in after the page head: wait for the first before counting.
    await expect(charts.first()).toBeVisible();
    expect(await charts.count()).toBeGreaterThan(0);
    for (const chart of await charts.all()) {
      const labels = chart.locator(".adm-cols-x text:visible");
      await expect(labels.first()).toBeVisible();
      const boxes = await labels.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
      expect(boxes.length).toBeGreaterThan(1);
      for (let i = 1; i < boxes.length; i++) expect(boxes[i].left).toBeGreaterThanOrEqual(boxes[i - 1].right);
    }
  }

  // Phones: two lines a recent lead; per person, the three numbers on one line.
  if (width <= 760) {
    const first = page.getByRole("region", { name: d.recent.title }).locator("tbody tr").first();
    const box = async (sel: string) => (await first.locator(sel).boundingBox())!;
    const [name, chip, when, form] = [
      await box("th"),
      await box(".adm-recent-status"),
      await box(".adm-recent-when"),
      await box(".adm-recent-form"),
    ];
    const middle = (b: { y: number; height: number }) => b.y + b.height / 2;
    expect(Math.abs(middle(name) - middle(chip))).toBeLessThan(6);
    expect(Math.abs(middle(when) - middle(form))).toBeLessThan(6);
    expect(when.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
    await expect(first.locator(".adm-recent-person")).toBeHidden();
    const person = page.getByRole("region", { name: d.people.title }).locator("tbody tr").first();
    const tops = await person.locator("td").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
    expect(new Set(tops).size).toBe(1);
  }
  expect(violations).toEqual([]);
});

test("no leads yet: the Dashboard says so", async ({ page }) => {
  await signIn(page, "empty@example.test");
  await page.goto("/admin");
  await expect(page.getByText(d.empty)).toBeVisible();
  await expect(page.locator(".adm-chart")).toHaveCount(0);
  await expect(page.locator(".adm-metric")).toHaveCount(0);
});

test("signed out: the Dashboard sends to the sign-in page", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
});
