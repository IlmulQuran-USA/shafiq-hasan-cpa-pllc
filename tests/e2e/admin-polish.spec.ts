import AxeBuilder from "@axe-core/playwright";
import { test, type Locator, type Page } from "@playwright/test";
import { adminText as t, adminUse, expect, openMenu, passwordStep, signIn } from "./admin-helpers";

test.use(adminUse);
test.describe.configure({ timeout: 180_000 });

/*
 * Admin polish (the owner's review of 2026-12-18): the status pills' even spacing, table cells
 * in the middle of their rows, 40px fields and buttons (44px on a touch screen) while the
 * public site keeps 48px, the person's email in the menu, the Dashboard's head with the
 * viewer's own time, compact number cards that are links, and every row of cards one height
 * on the Dashboard and the Visitors page. The last test records screenshots (e2e-traces).
 * staff@example.test is the owner.
 */
const OWNER = "staff@example.test";
const d = t.dashboard;

type Box = { x: number; y: number; width: number; height: number };
const box = async (l: Locator) => (await l.boundingBox()) as Box;
const middle = (b: Box) => b.y + b.height / 2;
const coarse = (page: Page) => page.evaluate(() => matchMedia("(pointer: coarse)").matches);

async function checkScreen(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
    screen,
  ).toEqual([]);
}

async function openDashboard(page: Page) {
  await page.goto("/admin");
  await expect(page.getByRole("region", { name: d.recent.title })).toBeVisible();
}

test("status pills: the coloured pill sits 5px from the chip's top, bottom and left; 6px to its number", async ({
  page,
}) => {
  await signIn(page, OWNER);
  const chips = page.getByRole("navigation", { name: t.leads.status_filter }).locator("a.adm-chip:has(.adm-status)");
  await expect(chips).toHaveCount(5);
  for (const chip of await chips.all()) {
    // Inside the chip's 1px border.
    const c = await box(chip);
    const pill = await box(chip.locator(".adm-status"));
    const count = await box(chip.locator(".adm-chip-n"));
    const top = pill.y - (c.y + 1);
    const bottom = c.y + c.height - 1 - (pill.y + pill.height);
    const left = pill.x - (c.x + 1);
    expect(Math.abs(top - 5), `top ${top}`).toBeLessThan(0.75);
    expect(Math.abs(bottom - 5), `bottom ${bottom}`).toBeLessThan(0.75);
    expect(Math.abs(left - 5), `left ${left}`).toBeLessThan(0.75);
    expect(Math.abs(count.x - (pill.x + pill.width) - 6), "word to number").toBeLessThan(0.75);
    // The number sits on the pill's middle line.
    expect(Math.abs(middle(count) - middle(pill))).toBeLessThan(1.5);
  }
});

test("tables: every cell is in the middle of its row; on phones each label is on its value's first line", async ({
  page,
}) => {
  await signIn(page, OWNER);
  const width = page.viewportSize()!.width;
  for (const url of ["/admin/leads", "/admin/activity", "/admin/audit", "/admin/team", "/admin"]) {
    await page.goto(url);
    // On phones the tick box has no label: it sits in the card's top right corner, centred in its 44px.
    const cells = page.locator(
      `main .adm-table tbody tr:not(.adm-day-row) > :is(td, th)${width > 760 ? "" : ":not(.adm-pick)"}`,
    );
    await expect(cells.first()).toBeAttached();
    const aligns = new Set(await cells.evaluateAll((els) => els.map((e) => getComputedStyle(e).verticalAlign)));
    if (width > 760) expect([...aligns], url).toEqual(["middle"]);
    else {
      const items = new Set(await cells.evaluateAll((els) => els.map((e) => getComputedStyle(e).alignItems)));
      expect([...items], url).toEqual(["baseline"]);
    }
  }
  if (width > 760) {
    // A Leads row: the checkbox, the status pill and a two-line cell share the row's middle.
    await page.goto("/admin/leads");
    const row = page.locator("main .adm-table tbody tr").first();
    const r = await box(row);
    for (const part of [row.locator("input[type=checkbox]"), row.locator(".adm-status"), row.locator("td").nth(2)]) {
      expect(Math.abs(middle(await box(part)) - middle(r))).toBeLessThan(2);
    }
  }
});

test("fields and buttons: 40px in the admin (44px on touch), a button as tall as the field beside it; the code boxes keep 48px", async ({
  page,
}) => {
  await page.goto("/admin/login");
  const h = (await coarse(page)) ? 44 : 40;
  const email = page.getByRole("textbox", { name: t.sign_in.email });
  await expect(email).toBeVisible();
  expect((await box(email)).height).toBeCloseTo(h, 0);
  // The password field holds its 44px show/hide button, so it is 44px everywhere.
  expect((await box(page.locator("input[name=password]"))).height).toBeCloseTo(44, 0);
  expect((await box(page.getByRole("button", { name: t.sign_in.button }))).height).toBeCloseTo(h, 0);
  await checkScreen(page, "sign-in");

  await passwordStep(page, OWNER);
  await expect(page.getByRole("heading", { level: 1, name: t.code.title })).toBeVisible();
  for (const b of await page.locator(".adm-otp-box").all()) expect((await box(b)).height).toBeCloseTo(48, 0);
  expect((await box(page.getByRole("button", { name: t.code.button }))).height).toBeCloseTo(h, 0);

  await page.context().clearCookies();
  await signIn(page, OWNER);
  // Leads: the search field and its button, side by side from 761px, one height.
  const field = await box(page.locator("#adm-q"));
  const button = await box(page.locator("main .adm-search-row > .btn"));
  expect(field.height).toBeCloseTo(h, 0);
  expect(button.height).toBeCloseTo(h, 0);
  if (page.viewportSize()!.width > 760) expect(button.y).toBeCloseTo(field.y, 0);
});

test("the public site's fields and buttons stay 48px", async ({ page }) => {
  await page.goto("/contact");
  const form = page.locator("main form").first();
  const fields = form.locator("input.field-control:visible");
  await expect(fields.first()).toBeVisible();
  for (const f of await fields.all()) expect((await box(f)).height).toBeCloseTo(48, 0);
  const select = form.locator("select.field-control:visible");
  for (const s of await select.all()) expect((await box(s)).height).toBeCloseTo(48, 0);
  expect((await box(form.locator("button[type=submit]"))).height).toBeCloseTo(48, 0);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--field-h").trim())).toBe(
    "48px",
  );
});

test("the menu: the person's email under the name; a long one wraps and never widens the menu", async ({ page }) => {
  await signIn(page, OWNER);
  const width = page.viewportSize()!.width;
  const menu = await openMenu(page);
  const who = menu.locator(".adm-who:visible");
  await expect(who.locator(".adm-who-email")).toHaveText(OWNER);
  const name = await box(who.locator(".adm-who-name"));
  const email = await box(who.locator(".adm-who-email"));
  const role = await box(who.locator(".adm-who-role"));
  expect(email.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
  expect(role.y).toBeGreaterThanOrEqual(email.y + email.height - 1);
  // 12px at least, quiet.
  expect(await who.locator(".adm-who-email").evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(12);
  // A long address wraps inside the menu.
  const before = await box(menu.locator(".adm-account"));
  await who.locator(".adm-who-email").evaluate((e) => {
    e.textContent = "a.very.long.address.for.a.member.of.the.team@accounting-and-tax-services.example.test";
  });
  const after = await box(menu.locator(".adm-account"));
  expect(after.width).toBeCloseTo(before.width, 0);
  const longEmail = await box(who.locator(".adm-who-email"));
  expect(longEmail.x + longEmail.width).toBeLessThanOrEqual(after.x + after.width + 0.5);
  expect(longEmail.height).toBeGreaterThan(email.height);

  // The icons-only menu (761–1080px) hides it with the name: clipped to 1px, kept for screen readers.
  if (width > 760) {
    await page.setViewportSize({ width: 900, height: 900 });
    await expect.poll(async () => (await box(page.locator(".adm-sidebar .adm-who"))).width).toBeLessThanOrEqual(1);
    await expect(page.locator(".adm-sidebar .adm-who .adm-who-email")).toHaveCount(1);
  }
});

// Two zones: a long name and the shortest ("UTC"), which once wrapped under the switch.
for (const [zone, shown] of [
  ["Asia/Dhaka", "Asia\\/Dhaka \\(GMT\\+6\\)"],
  ["UTC", "UTC \\(GMT(\\+0)?\\)"],
] as const) {
  test.describe(`the Dashboard's head (${zone})`, () => {
    test.use({ timezoneId: zone });

    test("the range switch on the right, the viewer's own time beside it; nothing of it on the server", async ({
      page,
    }) => {
      await signIn(page, OWNER);
      // The server's page has no clock: it is drawn in the browser only.
      const html = await (await page.request.get("/admin")).text();
      expect(html).not.toContain('class="adm-clock"');
      await openDashboard(page);
      const clock = page.locator(".adm-clock");
      await expect(clock.locator(".adm-clock-label")).toHaveText(d.clock.label);
      await expect(clock.locator("time")).toHaveText(
        new RegExp(`^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), [A-Z][a-z]{2} \\d{1,2}, \\d{4} · \\d{1,2}:\\d{2} (AM|PM) · ${shown}$`),
      );
      const width = page.viewportSize()!.width;
      const title = await box(page.getByRole("heading", { level: 1, name: d.title }));
      const ranges = await box(page.getByRole("navigation", { name: d.charts.ranges_label }));
      const time = await box(clock);
      if (width > 760) {
        expect(ranges.x).toBeGreaterThan(title.x + title.width);
        expect(time.x).toBeGreaterThan(ranges.x + ranges.width);
        expect(Math.abs(middle(time) - middle(ranges))).toBeLessThan(12);
        // Smaller than the old switch (44px links): 32px on a mouse.
        expect((await box(page.getByRole("navigation", { name: d.charts.ranges_label }).getByRole("link").first())).height).toBeCloseTo(
          (await coarse(page)) ? 44 : 32,
          0,
        );
      } else {
        expect(ranges.y).toBeGreaterThan(title.y);
        expect(time.y).toBeGreaterThanOrEqual(ranges.y + ranges.height - 1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      // The lists and charts stay in Central time; the note says so.
      await expect(page.locator(".adm-dash-head .adm-intro")).toContainText("Central time");
    });
  });
}

test("number cards: compact, a 44px icon tile with a 24px icon; four a row at 1440, two on phones; a card is its list's link", async ({
  page,
}) => {
  await signIn(page, OWNER);
  await openDashboard(page);
  const width = page.viewportSize()!.width;
  const cards = page.locator(".adm-metrics-8 .adm-metric");
  await expect(cards).toHaveCount(8);
  const boxes = await cards.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
  if (width >= 1100) {
    // About half the old height (255px before).
    for (const b of boxes) expect(b.height).toBeLessThan(150);
    expect(new Set(boxes.slice(0, 4).map((b) => Math.round(b.top))).size).toBe(1);
    expect(boxes[4].top).toBeGreaterThan(boxes[3].bottom);
    const tile = await box(cards.first().locator(".adm-metric-tile"));
    expect(tile.width).toBeCloseTo(44, 0);
    expect(tile.height).toBeCloseTo(44, 0);
    expect((await box(cards.first().locator(".adm-metric-tile svg"))).width).toBeCloseTo(24, 0);
  } else {
    expect(Math.round(boxes[0].top)).toBe(Math.round(boxes[1].top));
    expect(boxes[2].top).toBeGreaterThan(boxes[1].bottom - 1);
  }
  // The cards of a row share one height.
  for (let i = 0; i < 8; i += width >= 1100 ? 4 : 2) {
    const row = boxes.slice(i, i + (width >= 1100 ? 4 : 2));
    for (const b of row) expect(Math.abs(b.height - row[0].height)).toBeLessThan(1);
  }
  // No "View list" line of its own; the link keeps its name, and a click anywhere on the card opens the list.
  await expect(cards.getByText(d.cards.view_list, { exact: true })).toHaveCount(0);
  const first = cards.first();
  const link = first.getByRole("link", { name: new RegExp(`^${d.cards.view_list}: `) });
  const href = await link.getAttribute("href");
  const c = await box(first);
  await page.mouse.click(c.x + c.width - 12, c.y + c.height - 8);
  await expect(page).toHaveURL(new RegExp(`${href!.replace(/[?]/g, "\\?")}$`));
});

/** At 1440: in every row of cards, the cards share one height and one top. */
async function rowsEven(page: Page) {
  const rows = page.locator("main .adm-v3-row");
  expect(await rows.count()).toBeGreaterThan(0);
  for (const row of await rows.all()) {
    const cards = await row.locator(":scope > *").evaluateAll((els) =>
      els.map((e) => ({ id: e.querySelector("h2")?.textContent ?? "", ...e.getBoundingClientRect().toJSON() })),
    );
    for (const c of cards) {
      expect(Math.abs(c.height - cards[0].height), `${c.id} beside ${cards[0].id}`).toBeLessThan(1);
      expect(Math.abs(c.top - cards[0].top), c.id).toBeLessThan(1);
    }
  }
}

test("equal heights: at 1440 every row of cards on the Dashboard and the Visitors page is one height", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width < 1100, "Rows side by side from 1100px.");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, OWNER);
  await openDashboard(page);
  // The rows named by the owner, in the new order.
  const titles = await page.locator("main .adm-v3-row").evaluateAll((rows) =>
    rows.map((r) => [...r.querySelectorAll(":scope > * h2")].map((h) => h.textContent)),
  );
  const c = d.charts;
  expect(titles).toEqual(
    expect.arrayContaining([
      [c.countries.title, c.funnel.title],
      [c.status_donut.title, c.service.title, c.heard.title, c.form.title],
    ]),
  );
  await rowsEven(page);
  await page.goto("/admin?range=365");
  await expect(page.getByRole("region", { name: d.recent.title })).toBeVisible();
  await rowsEven(page);
  await page.goto("/admin/visitors");
  await expect(page.getByRole("region", { name: t.visitors.days.title })).toBeVisible();
  await rowsEven(page);
});

test("axe: the Dashboard, the Visitors page and Leads pass", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, OWNER);
  await checkScreen(page, "leads");
  await openDashboard(page);
  await checkScreen(page, "dashboard");
  await page.goto("/admin/visitors");
  await expect(page.getByRole("region", { name: t.visitors.days.title })).toBeVisible();
  await checkScreen(page, "visitors");
});

test("screenshots: the menu with the email, the Dashboard's head and cards, the sign-in fields", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Recorded once per width, in Chromium.");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const width = page.viewportSize()!.width;
  const shot = (name: string, l?: Locator) =>
    (l ?? page).screenshot({ path: test.info().outputPath(`polish-${name}-${width}.png`) });
  await page.goto("/admin/login");
  await expect(page.getByRole("button", { name: t.sign_in.button })).toBeVisible();
  await shot("sign-in");
  await signIn(page, OWNER);
  await shot("leads-top");
  await openDashboard(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot("dashboard-top");
  await shot("menu", await openMenu(page));
});
