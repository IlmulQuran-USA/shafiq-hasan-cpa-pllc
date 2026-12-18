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

test("the menu: the person's email under the name, on one line; from 1081px the menu grows with it, up to 340px", async ({
  page,
}) => {
  await signIn(page, OWNER);
  const width = page.viewportSize()!.width;
  const menu = await openMenu(page);
  const who = menu.locator(".adm-who:visible");
  const emailEl = who.locator(".adm-who-email");
  await expect(emailEl).toHaveText(OWNER);
  await expect(emailEl).toHaveAttribute("title", OWNER);
  const name = await box(who.locator(".adm-who-name"));
  const email = await box(emailEl);
  const role = await box(who.locator(".adm-who-role"));
  expect(email.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
  expect(role.y).toBeGreaterThanOrEqual(email.y + email.height - 1);
  // 12px at least, quiet.
  expect(await emailEl.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(12);
  if (width <= 760) {
    // The phone drawer is unchanged: a long address wraps inside it.
    const before = await box(menu.locator(".adm-account"));
    await emailEl.evaluate((e) => {
      e.textContent = "a.very.long.address.for.a.member.of.the.team@accounting-and-tax-services.example.test";
    });
    const after = await box(menu.locator(".adm-account"));
    expect(after.width).toBeCloseTo(before.width, 0);
    expect((await box(emailEl)).height).toBeGreaterThan(email.height);
    return;
  }
  // From 1081px: 240px for a short address; one line however long; the menu grows with it
  // up to 340px and the page's content follows; longer still, it ends in "…".
  const sidebar = page.locator(".adm-sidebar");
  const main = page.locator("main");
  expect((await box(sidebar)).width).toBeCloseTo(240, 0);
  const lineH = email.height;
  const grow = async (text: string) => {
    await emailEl.evaluate((e, t) => {
      e.textContent = t;
      e.setAttribute("title", t);
    }, text);
    return {
      menu: (await box(sidebar)).width,
      main: (await box(main)).x,
      email: await box(emailEl),
      cut: await emailEl.evaluate((e) => e.scrollWidth > e.clientWidth + 1),
    };
  };
  const mid = await grow("first.last@accounting-firm.example");
  expect(mid.email.height).toBeCloseTo(lineH, 0);
  expect(mid.menu).toBeGreaterThan(240);
  expect(mid.menu).toBeLessThanOrEqual(340);
  expect(mid.cut).toBe(false);
  expect(mid.main).toBeGreaterThanOrEqual(mid.menu - 1);
  const long = await grow("a.very.long.address.for.a.member.of.the.team@accounting-and-tax-services.example.test");
  expect(long.menu).toBeCloseTo(340, 0);
  expect(long.email.height).toBeCloseTo(lineH, 0);
  expect(long.cut).toBe(true);
  expect(await emailEl.evaluate((e) => getComputedStyle(e).textOverflow)).toBe("ellipsis");
  // Its whole text is still there for screen readers.
  await expect(emailEl).toHaveText(/team@accounting-and-tax-services\.example\.test$/);

  // The icons-only menu (761–1080px) hides it with the name: clipped to 1px, kept for screen readers.
  await page.setViewportSize({ width: 900, height: 900 });
  await expect.poll(async () => (await box(page.locator(".adm-sidebar .adm-who"))).width).toBeLessThanOrEqual(1);
  await expect(page.locator(".adm-sidebar .adm-who .adm-who-email")).toHaveCount(1);
});

// Two zones: a long name and the shortest ("UTC"), which once wrapped under the switch.
for (const [zone, shown] of [
  ["Asia/Dhaka", "Asia\\/Dhaka \\(GMT\\+6\\)"],
  ["UTC", "UTC \\(GMT(\\+0)?\\)"],
] as const) {
  test.describe(`the Dashboard's head (${zone})`, () => {
    test.use({ timezoneId: zone });

    test("the viewer's own time in two lines, ticking; the range switch under it; nothing of it on the server", async ({
      page,
    }) => {
      await signIn(page, OWNER);
      // The server's page has no clock: it is drawn in the browser only.
      const html = await (await page.request.get("/admin")).text();
      expect(html).not.toContain('class="adm-clock"');
      await openDashboard(page);
      const clock = page.locator(".adm-clock");
      // No label; line 1 the date and the time with seconds, line 2 the zone; an icon before each.
      await expect(clock).not.toContainText("Your time");
      const time = clock.locator("time");
      await expect(time).toHaveText(
        /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), [A-Z][a-z]{2} \d{1,2}, \d{4} · \d{1,2}:\d{2}:\d{2} (AM|PM)$/,
      );
      await expect(clock.locator(".adm-clock-zone")).toHaveText(new RegExp(`^${shown}$`));
      await expect(clock.locator("svg")).toHaveCount(2);
      // It ticks each second; no live region announces it.
      const first = await time.textContent();
      await expect.poll(() => time.textContent(), { timeout: 3000 }).not.toBe(first);
      expect(
        await clock.evaluate((e) => {
          for (let n: Element | null = e; n; n = n.parentElement) if (n.getAttribute("aria-live") || n.getAttribute("role") === "status") return true;
          return false;
        }),
      ).toBe(false);
      const width = page.viewportSize()!.width;
      const title = await box(page.getByRole("heading", { level: 1, name: d.title }));
      const ranges = await box(page.getByRole("navigation", { name: d.charts.ranges_label }));
      const clockBox = await box(clock);
      const line1 = await box(clock.locator(".adm-clock-line").first());
      const line2 = await box(clock.locator(".adm-clock-line").nth(1));
      const cards = await box(page.locator(".adm-metrics-8"));
      // The switch under the clock.
      expect(ranges.y).toBeGreaterThanOrEqual(clockBox.y + clockBox.height - 1);
      if (width > 760) {
        expect(clockBox.x).toBeGreaterThan(title.x + title.width);
        // Right-aligned: both lines and the switch end where the number cards end.
        expect(Math.abs(line1.x + line1.width - (cards.x + cards.width))).toBeLessThanOrEqual(1);
        expect(Math.abs(line2.x + line2.width - (cards.x + cards.width))).toBeLessThanOrEqual(1);
        expect(Math.abs(ranges.x + ranges.width - (cards.x + cards.width))).toBeLessThanOrEqual(1);
        // Smaller than the old switch (44px links): 32px on a mouse.
        expect((await box(page.getByRole("navigation", { name: d.charts.ranges_label }).getByRole("link").first())).height).toBeCloseTo(
          (await coarse(page)) ? 44 : 32,
          0,
        );
      } else {
        expect(clockBox.y).toBeGreaterThan(title.y);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      // The lists and charts stay in Central time; the note says so.
      await expect(page.locator(".adm-dash-head .adm-intro")).toContainText("Central time");
    });
  });
}

test("number cards: no empty row at the top; from 1081px the icon tile as tall as the text; the border takes the card's color; a card is its list's link", async ({
  page,
}) => {
  await signIn(page, OWNER);
  await openDashboard(page);
  const width = page.viewportSize()!.width;
  const cards = page.locator(".adm-metrics-8 .adm-metric");
  await expect(cards).toHaveCount(8);
  const boxes = await cards.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
  const perRow = width >= 1100 ? 4 : 2;
  if (width >= 1100) {
    for (const b of boxes) expect(b.height).toBeLessThan(150);
    expect(new Set(boxes.slice(0, 4).map((b) => Math.round(b.top))).size).toBe(1);
    expect(boxes[4].top).toBeGreaterThan(boxes[3].bottom);
  } else {
    expect(Math.round(boxes[0].top)).toBe(Math.round(boxes[1].top));
    expect(boxes[2].top).toBeGreaterThan(boxes[1].bottom - 1);
  }
  // The cards of a row share one height.
  for (let i = 0; i < 8; i += perRow) {
    const row = boxes.slice(i, i + perRow);
    for (const b of row) expect(Math.abs(b.height - row[0].height)).toBeLessThan(1);
  }
  // In every card: the label's top is the tile's top (item 1, linked or not), 15px below
  // the card's top; from 1081px the tile ends level with the last line of text (item 2).
  const parts = await cards.evaluateAll((els) =>
    els.map((card) => {
      const r = (sel: string) => card.querySelector(sel)!.getBoundingClientRect();
      const lines = [...card.querySelectorAll(".adm-metric-label, .adm-metric-value, .adm-metric-help, .adm-metric-change")];
      return {
        card: card.getBoundingClientRect().top,
        label: r(".adm-metric-label").top,
        tile: r(".adm-metric-tile").toJSON() as DOMRect,
        icon: r(".adm-metric-tile svg").width,
        last: Math.max(...lines.map((l) => l.getBoundingClientRect().bottom)),
        linked: card.classList.contains("adm-metric-linked"),
      };
    }),
  );
  // The cards that count leads are links (six in the test data); the visitor cards are not.
  expect(parts.filter((p) => p.linked).length).toBeGreaterThan(0);
  expect(parts.filter((p) => !p.linked).length).toBeGreaterThan(0);
  for (const [i, p] of parts.entries()) {
    if (width > 760) {
      expect(Math.abs(p.label - p.tile.top), `card ${i + 1}`).toBeLessThanOrEqual(0.5);
      expect(Math.abs(p.label - p.card - 15), `card ${i + 1}`).toBeLessThanOrEqual(0.5);
    }
    if (width >= 1100) {
      expect(p.tile.width, `card ${i + 1}`).toBeCloseTo(56, 0);
      expect(p.icon, `card ${i + 1}`).toBeCloseTo(28, 0);
      expect(Math.abs(p.tile.bottom - p.last), `card ${i + 1}`).toBeLessThanOrEqual(0.5);
    }
  }
  // Hover and keyboard focus: all four sides of the border take the card's own color.
  const border = (l: Locator) =>
    l.evaluate((e) => {
      const s = getComputedStyle(e);
      return { sides: [s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor], tone: s.getPropertyValue("--tone").trim() };
    });
  const toRgb = (page: Page, color: string) =>
    page.evaluate((c) => {
      const el = document.createElement("i");
      el.style.color = c;
      document.body.append(el);
      const out = getComputedStyle(el).color;
      el.remove();
      return out;
    }, color);
  for (const i of [0, 6]) {
    const card = cards.nth(i);
    await card.hover();
    const b = await border(card);
    const tone = await toRgb(page, b.tone);
    await expect.poll(async () => (await border(card)).sides).toEqual([tone, tone, tone, tone]);
  }
  await page.mouse.move(0, 0);
  await cards.first().getByRole("link").focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  // The border fades to the card's color over --dur-fast: wait for it, as on hover.
  const tone = await toRgb(page, (await border(cards.first())).tone);
  await expect.poll(async () => (await border(cards.first())).sides).toEqual([tone, tone, tone, tone]);
  expect(await cards.first().evaluate((e) => getComputedStyle(e).outlineStyle)).toBe("solid");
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

test("Settings: one panel, its four boxes in two columns from 1081px, one height a row, in their order", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/admin/settings");
  const width = page.viewportSize()!.width;
  const panel = page.locator(".adm-settings-panel");
  await expect(panel).toHaveCount(1);
  // The panel in the theme's color with a border; the boxes white on it.
  const look = await panel.evaluate((e) => {
    const s = getComputedStyle(e);
    const root = getComputedStyle(document.documentElement);
    const probe = (v: string) => {
      const i = document.createElement("i");
      i.style.color = root.getPropertyValue(v);
      document.body.append(i);
      const c = getComputedStyle(i).color;
      i.remove();
      return c;
    };
    return { bg: s.backgroundColor, border: s.borderTopStyle, want: probe("--bg-secondary"), white: probe("--bg-primary") };
  });
  expect(look.bg).toBe(look.want);
  expect(look.border).toBe("solid");
  const boxes = panel.locator(":scope > .adm-settings");
  await expect(boxes).toHaveCount(4);
  for (const b of await boxes.all()) expect(await b.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(look.white);
  // Reading and keyboard order: My account, the sign-in rule, keeping form requests, note templates.
  const ids = await boxes.evaluateAll((els) => els.map((e) => e.getAttribute("aria-labelledby")));
  expect(ids).toEqual(["adm-account", "adm-firm", "adm-retention-title", "adm-templates"]);
  const r = await boxes.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
  if (width >= 1100) {
    // Two columns; the boxes of a row share their top and their height.
    expect(Math.round(r[0].top)).toBe(Math.round(r[1].top));
    expect(Math.round(r[2].top)).toBe(Math.round(r[3].top));
    expect(r[1].left).toBeGreaterThan(r[0].right);
    expect(r[2].top).toBeGreaterThan(r[0].bottom);
    expect(Math.abs(r[0].height - r[1].height)).toBeLessThan(1);
    expect(Math.abs(r[2].height - r[3].height)).toBeLessThan(1);
    // Inside a box the content uses its width: the sign-in rule's choices and warning, and the forms.
    for (const sel of [".adm-policy", ".adm-warning", ".adm-settings-form"]) {
      const inner = panel.locator(sel).first();
      if (!(await inner.count())) continue;
      const box = await inner.evaluate((e) => {
        const card = e.closest(".adm-settings")!;
        const s = getComputedStyle(card);
        const c = card.getBoundingClientRect();
        return { w: e.getBoundingClientRect().width, room: c.width - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - 2 };
      });
      expect(box.w, sel).toBeGreaterThanOrEqual(box.room - 1);
    }
  } else {
    // One column below 1081px.
    for (let i = 1; i < 4; i++) expect(r[i].top).toBeGreaterThan(r[i - 1].bottom - 1);
    for (const b of r) expect(Math.abs(b.width - r[0].width)).toBeLessThan(1);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await checkScreen(page, "settings");
});

test("Settings for staff: their own account alone, across the panel", async ({ page }) => {
  await signIn(page, "helper@example.test");
  await page.goto("/admin/settings");
  const boxes = page.locator(".adm-settings-panel > .adm-settings");
  await expect(boxes).toHaveCount(1);
  const [panel, box] = await Promise.all([page.locator(".adm-settings-panel").boundingBox(), boxes.first().boundingBox()]);
  // The panel's whole inner width (its 20px padding and 1px border on each side).
  expect(box!.width).toBeGreaterThanOrEqual(panel!.width - 2 * 21 - 0.5);
});
