import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { test, type Page } from "@playwright/test";
import { adminText as t, adminUse, expect, signIn } from "./admin-helpers";

test.use(adminUse);
test.describe.configure({ timeout: 180_000 });

/*
 * Admin v3, the Dashboard and the Visitors page as a person sees them (the review of
 * pull request 40): the layout checks no other spec made, run at 375 and 1440 in both
 * browsers. CI runs this file twice: in the "check" job with the counter off (the firm's
 * setting) and in the "visits" job with it on (scripts/visit-counter-on.mjs). The last
 * test records screenshots into test-results/ (uploaded as the e2e-traces artifacts).
 * staff@example.test is the owner; helper@example.test is staff; empty@example.test sees no leads.
 */
const d = t.dashboard;
const c = d.charts;
const counterOn =
  JSON.parse(readFileSync(path.join(process.cwd(), "content/site.json"), "utf8")).analytics.visit_counter === "on";
const OWNER = "staff@example.test";
const STAFF = "helper@example.test";

/** The Dashboard, streamed to the end (the recent leads are its last card). */
async function openDashboard(page: Page, url = "/admin") {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1, name: d.title })).toBeVisible();
  await expect(page.getByRole("region", { name: d.recent.title })).toBeVisible();
}

async function openVisitors(page: Page, url = "/admin/visitors") {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1, name: t.visitors.title })).toBeVisible();
  if (counterOn) await expect(page.getByRole("region", { name: c.countries.title })).toBeVisible();
}

type Box = { left: number; right: number; top: number; bottom: number };
const meet = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

test("When leads arrive: a real table, each weekday's eight squares in one row left to right, under 400px tall", async ({
  page,
}) => {
  await signIn(page, OWNER);
  await openDashboard(page);
  const grid = page.getByRole("region", { name: c.grid.title });
  const table = grid.locator("table.adm-heat");
  await expect(table).toBeVisible();
  expect(await table.evaluate((e) => getComputedStyle(e).display)).toBe("table");
  const rows = table.locator("tbody tr");
  await expect(rows).toHaveCount(7);
  for (const row of await rows.all()) {
    const boxes = await row.locator("td").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
    expect(boxes).toHaveLength(8);
    for (const b of boxes) expect(Math.abs(b.top - boxes[0].top)).toBeLessThan(1);
    for (let i = 1; i < boxes.length; i++) expect(boxes[i].left).toBeGreaterThanOrEqual(boxes[i - 1].right - 0.5);
  }
  // The eight block headings stand over their columns.
  const heads = await table.locator("thead th.adm-heat-block").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
  const first = await rows.first().locator("td").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
  expect(heads).toHaveLength(8);
  for (let i = 0; i < 8; i++) expect(Math.abs(heads[i].left - first[i].left)).toBeLessThan(1);
  expect((await table.boundingBox())!.height).toBeLessThan(400);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test("no console error and no page error on the Dashboard and the Visitors page, for the owner and for staff", async ({
  browser,
}) => {
  for (const who of [OWNER, STAFF]) {
    const context = await browser.newContext({ ...adminUse, viewport: test.info().project.use.viewport });
    const page = await context.newPage();
    await signIn(page, who);
    // From here on: the sign-in pages are other specs' business.
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(`${who} console: ${m.text().slice(0, 200)}`);
    });
    page.on("pageerror", (e) => errors.push(`${who} page error: ${e.message.slice(0, 200)}`));
    await openDashboard(page);
    await openVisitors(page);
    // A client-side visit too: the menu's links keep both pages in one document.
    await openDashboard(page, "/admin?range=90");
    expect(errors).toEqual([]);
    await context.close();
  }
});

test("every chart: no two x-axis labels meet, on the Dashboard at every range and on the Visitors page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, OWNER);
  const pages = [
    ...["30", "90", "365"].map((r) => ({ url: `/admin?range=${r}`, open: openDashboard })),
    ...(counterOn ? ["30", "90", "365"].map((r) => ({ url: `/admin/visitors?range=${r}`, open: openVisitors })) : []),
  ];
  let charts = 0;
  for (const { url, open } of pages) {
    await open(page, url);
    // Every svg that holds x-axis labels (columns, the stacked area, the area chart).
    const groups = await page
      .locator("main svg:has(text.adm-chart-tick)")
      .evaluateAll((svgs) =>
        svgs
          .filter((s) => s.getClientRects().length > 0)
          .map((s) =>
            [...s.querySelectorAll("text.adm-chart-tick")]
              .filter((e) => getComputedStyle(e).display !== "none" && e.getClientRects().length > 0)
              .map((e) => {
                const r = e.getBoundingClientRect();
                return { text: e.textContent, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
              })
              .sort((a, b) => a.left - b.left),
          ),
      );
    for (const labels of groups) {
      if (labels.length === 0) continue;
      charts++;
      for (let i = 1; i < labels.length; i++) {
        expect(meet(labels[i - 1], labels[i]), `${url}: "${labels[i - 1].text}" meets "${labels[i].text}"`).toBe(false);
      }
    }
  }
  expect(charts).toBeGreaterThan(0);
});

test("country rows: a name never meets a number, on the Dashboard and on the Visitors page", async ({ page }) => {
  test.skip(!counterOn, "With the counter off there are no country rows (the visits job runs this with it on).");
  await signIn(page, OWNER);
  for (const [url, open] of [
    ["/admin", openDashboard],
    ["/admin/visitors", openVisitors],
  ] as const) {
    await open(page, url);
    const rows = page.getByRole("region", { name: c.countries.title }).locator(".adm-geo-row");
    expect(await rows.count()).toBeGreaterThan(0);
    for (const row of await rows.all()) {
      const name = (await row.locator(".adm-geo-name").boundingBox())!;
      for (const num of await row.locator(".adm-geo-num").all()) {
        const b = (await num.boundingBox())!;
        const box = (x: typeof b) => ({ left: x.x, right: x.x + x.width, top: x.y, bottom: x.y + x.height });
        expect(meet(box(name), box(b)), `${url}: ${await row.locator(".adm-geo-name").textContent()}`).toBe(false);
      }
    }
    // The map is drawn as wide as its card's content, and no wider.
    const card = page.getByRole("region", { name: c.countries.title });
    const map = (await card.locator("svg.adm-map").boundingBox())!;
    const body = (await card.locator(".adm-chart-body").boundingBox())!;
    expect(map.width).toBeGreaterThan(body.width - 2);
    expect(map.width).toBeLessThanOrEqual(body.width + 1);
    // One heading per column of rows: two side by side, or one when the rows are stacked.
    const cols = await card.locator(".adm-geo-col").all();
    const lefts = new Set<number>();
    for (const col of cols) lefts.add(Math.round((await col.boundingBox())!.x));
    await expect(card.locator(".adm-geo-head:visible"), url).toHaveCount(lefts.size);
  }
});

test("counter off: no visitor number on the Dashboard, and a card with only a sentence has no table", async ({ page }) => {
  await signIn(page, OWNER);
  await openDashboard(page);
  const main = page.locator("main .adm-dash:visible");
  // Every chart card: its table only when it shows a chart.
  for (const card of await main.locator(".adm-chart").all()) {
    const sentence = await card.locator(".adm-v3-sentence, .adm-chart-empty").count();
    await expect(card.locator("details.adm-chart-table")).toHaveCount(sentence > 0 ? 0 : 1);
  }
  if (!counterOn) {
    const tile = (label: string) =>
      main.locator(".adm-metric").filter({ has: page.locator(".adm-metric-label").getByText(label, { exact: true }) });
    const per100 = tile(d.cards.per100);
    await expect(per100.locator(".adm-metric-value")).toHaveText(d.cards.counter_off);
    await expect(per100.locator(".adm-metric-help")).toHaveText(d.cards.per100_off);
    // No visitor number in either visitor tile (the label "Leads per 100 visitors" aside).
    for (const label of [d.cards.visitors, d.cards.per100]) {
      for (const part of await tile(label).locator("dd").all()) await expect(part).not.toContainText(/\d/);
    }
  }
});

test("screenshots: the Dashboard (owner, staff, no leads) and the Visitors page", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Recorded once per width, in Chromium.");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const width = page.viewportSize()!.width;
  const state = counterOn ? "on" : "off";
  const shot = async (name: string) =>
    page.screenshot({ path: test.info().outputPath(`v3-${name}-counter-${state}-${width}.png`), fullPage: true });

  await signIn(page, OWNER);
  await openDashboard(page);
  await shot("dashboard-owner");
  // Sizes for the pull request (no local build): the Dashboard's HTML as sent, the map's
  // markup, and the page's script files, each raw and gzipped, recorded next to the shots.
  const size = (text: string) => ({ bytes: Buffer.byteLength(text), gzip: gzipSync(text).length });
  const html = await (await page.request.get("/admin")).text();
  const map = counterOn ? await page.locator("svg.adm-map").first().evaluate((e) => e.outerHTML) : "";
  const scripts = await page.locator("script[src]").evaluateAll((els) => els.map((e) => (e as HTMLScriptElement).src));
  let js = { bytes: 0, gzip: 0 };
  for (const src of scripts) {
    const one = size(await (await page.request.get(src)).text());
    js = { bytes: js.bytes + one.bytes, gzip: js.gzip + one.gzip };
  }
  writeFileSync(
    test.info().outputPath(`sizes-dashboard-counter-${state}-${width}.json`),
    JSON.stringify({ html: size(html), map: size(map), scripts: { files: scripts.length, ...js } }, null, 2),
  );
  await openVisitors(page);
  await shot("visitors-owner");
  await page.context().clearCookies();

  await signIn(page, STAFF);
  await openDashboard(page);
  await shot("dashboard-staff");
  await page.context().clearCookies();

  await signIn(page, "empty@example.test");
  await page.goto("/admin");
  await expect(page.getByText(d.empty)).toBeVisible();
  await shot("dashboard-no-leads");
});
