import AxeBuilder from "@axe-core/playwright";
import { test, type Page } from "@playwright/test";
import { adminText as t, adminUse, expect, signIn } from "./admin-helpers";

test.use(adminUse);
test.describe.configure({ timeout: 180_000 });

/*
 * Admin v3, pull request C: the screens in plain English with one look (docs/admin-v3-plan.md
 * §9). The status pills and their counts (admin_leads.by_status), the filters line with
 * "Clear all", the Leads table's sticky head, a lead's step line and its timeline in days,
 * My activity and the Audit log in days with an icon per action, Team's initials and pills,
 * Settings' On/Off pills, and the empty sentences. The last test records screenshots into
 * test-results/ (uploaded as the e2e-traces artifact).
 * staff@example.test is the owner; helper@example.test is staff; empty@example.test sees no leads.
 */
const L = t.leads;
const statusText = t.statuses as Record<string, string>;
const OWNER = "staff@example.test";
const STAFF = "helper@example.test";
const EMPTY = "empty@example.test";
const STATUSES = ["new", "contacted", "booked", "closed", "spam"] as const;
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k]));
const num = (s: string | null) => Number((s ?? "").replace(/[^\d]/g, ""));

async function checkScreen(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
    screen,
  ).toEqual([]);
}

/** The number of leads the list says it shows (0 when it shows the empty sentence). */
async function listed(page: Page) {
  await expect(page.locator(".adm-count").or(page.locator(".adm-empty"))).toBeVisible();
  return (await page.locator(".adm-count").count()) ? num(await page.locator(".adm-count").textContent()) : 0;
}

test("status pills: All is the sum of the five, and each pill's number is the list it opens", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/admin/leads");
  const pills = page.getByRole("navigation", { name: L.status_filter });
  await expect(pills.locator("a.adm-chip")).toHaveCount(6);
  // One answer: the numbers on one page come from one call, so they agree with each other.
  const counts = await pills.locator(".adm-chip-n").allTextContents();
  const [all, ...five] = counts.map(num);
  expect(five.reduce((a, b) => a + b, 0)).toBe(all);
  expect(await listed(page)).toBe(all);
  await expect(pills.getByRole("link", { name: L.status_all, exact: false }).first()).toHaveAttribute(
    "aria-current",
    "page",
  );

  for (const s of STATUSES) {
    await pills.locator("a.adm-chip").filter({ hasText: statusText[s] }).click();
    await expect(page).toHaveURL(new RegExp(`status=${s}`));
    const current = pills.locator("a.adm-chip[aria-current=page]");
    await expect(current).toContainText(statusText[s]);
    expect(await listed(page), s).toBe(num(await current.locator(".adm-chip-n").textContent()));
  }

  // A pill changes the status only: the form filter and the view stay.
  await page.goto("/admin/leads?view=mine&form=contact");
  await pills.locator("a.adm-chip").filter({ hasText: statusText.new }).click();
  await expect(page).toHaveURL(/view=mine/);
  await expect(page).toHaveURL(/form=contact/);
  await expect(page).toHaveURL(/status=new/);
});

test('the filters line: each filter is "Label: value", one goes on its own, "Clear all" keeps the view', async ({
  page,
}) => {
  await signIn(page, OWNER);
  await page.goto("/admin/leads?view=mine&status=new&form=contact");
  const line = page.locator(".adm-in-use");
  const statusItem = fill(L.in_use_item, { label: L.status, value: statusText.new });
  const formItem = fill(L.in_use_item, { label: L.form, value: (t.forms as Record<string, string>).contact });
  await expect(line.locator("a.adm-in-use-item")).toHaveText([statusItem, formItem]);

  await line.getByRole("link", { name: fill(L.remove_filter, { filter: statusItem }) }).click();
  await expect(page).not.toHaveURL(/status=/);
  await expect(page).toHaveURL(/form=contact/);
  await expect(line.locator("a.adm-in-use-item")).toHaveText([formItem]);

  await line.getByRole("link", { name: L.clear, exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/leads\?view=mine$/);
  await expect(line).toHaveCount(0);
  await checkScreen(page, "leads, after Clear all");
});

test("the Leads table's head stays at the top of the window, and the table never scrolls sideways", async ({ page }) => {
  test.skip(test.info().project.name.endsWith("-375"), "phones show one card per lead, with no head");
  await signIn(page, OWNER);
  await page.goto("/admin/leads?size=30");
  const table = page.locator("table.adm-leads");
  const head = table.locator("thead th").nth(1);
  await expect(head).toBeVisible();
  const top = await table.evaluate((e) => e.getBoundingClientRect().top + window.scrollY);
  await page.evaluate((y) => window.scrollTo(0, y), top + 300);
  await expect.poll(async () => Math.round((await head.boundingBox())!.y)).toBe(0);
  const fits = await page.evaluate(() => {
    const wrap = document.querySelector(".adm-leads-box > .adm-table-wrap")!;
    return wrap.querySelector("table")!.getBoundingClientRect().width <= wrap.clientWidth + 1;
  });
  expect(fits).toBe(true);
});

test("one lead: the step line marks done, now and to come; the timeline is in days with an icon per line", async ({
  page,
}) => {
  await signIn(page, OWNER);
  await page.goto("/admin/leads?status=contacted");
  await page.locator("main tbody tr a[href^='/admin/leads/']").first().click();
  const steps = page.getByRole("list", { name: t.lead.steps_label });
  await expect(steps.locator("li")).toHaveCount(4);
  await expect(steps.locator("li[aria-current=step]")).toHaveText(statusText.contacted);
  await expect(steps.locator("li.adm-step-done")).toHaveText([`${statusText.new}, ${t.lead.step_done}`]);

  const timeline = page.locator(".adm-history:visible");
  const heads = await timeline.locator(".adm-tl-day-head").allTextContents();
  expect(heads.length).toBeGreaterThan(0);
  for (const h of heads) expect(h).toMatch(/^[A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}, \d{4}$/);
  expect(new Set(heads).size).toBe(heads.length);
  const lines = timeline.locator("li");
  expect(await lines.count()).toBe(await lines.locator(".adm-mark").count());

  // Spam is outside the steps: one sentence instead.
  await page.goto("/admin/leads?status=spam");
  const spam = page.locator("main tbody tr a[href^='/admin/leads/']");
  if (await spam.count()) {
    await spam.first().click();
    await expect(page.getByText(t.lead.step_spam)).toBeVisible();
    await expect(page.getByRole("list", { name: t.lead.steps_label })).toHaveCount(0);
  }
});

test("My activity and the Audit log: one heading row per day, an icon beside every action", async ({ page }) => {
  await signIn(page, OWNER);
  for (const [url, title] of [
    ["/admin/activity", t.activity.title],
    ["/admin/audit", t.audit.title],
  ] as const) {
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    const table = page.locator(".adm-table:visible");
    const heads = await table.locator("tr.adm-day-row th").allTextContents();
    expect(heads.length, url).toBeGreaterThan(0);
    for (const h of heads) expect(h, url).toMatch(/^[A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}, \d{4}$/);
    expect(new Set(heads).size, url).toBe(heads.length);
    const lines = table.locator("tbody tr:not(.adm-day-row)");
    expect(await lines.count(), url).toBe(await lines.locator("th .adm-mark").count());
    await checkScreen(page, url);
  }
});

test("Team: an initials circle and pills; Settings: an On/Off pill per setting", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/admin/team");
  const rows = page.locator(".adm-team tbody tr");
  await expect(rows.first()).toBeVisible();
  for (const row of await rows.all()) {
    await expect(row.locator(".adm-avatar")).toHaveText(/^\S{1,2}$/u);
    await expect(row.locator(".adm-avatar")).toHaveAttribute("aria-hidden", "true");
    // The authenticator and the state are always pills; the role too, unless the person was removed.
    expect(await row.locator(".adm-status").count()).toBeGreaterThanOrEqual(2);
  }
  const s = t.settings as unknown as { pill_on: string; pill_off: string; firm: { pill: Record<string, string> } };
  const PILL = new RegExp(`^(${[s.pill_on, s.pill_off, ...Object.values(s.firm.pill)].join("|")})$`);
  await page.goto("/admin/settings");
  const pills = page.locator(".adm-h-pill .adm-status");
  await expect(pills).toHaveCount(3);
  for (const p of await pills.all()) await expect(p).toHaveText(PILL);
  // The region keeps its heading's name: the pill is beside the heading, not in it.
  await expect(page.getByRole("region", { name: t.settings.retention.title, exact: true })).toBeVisible();
});

test("staff: Settings has one pill, the authenticator's", async ({ page }) => {
  await signIn(page, STAFF);
  await page.goto("/admin/settings");
  await expect(page.locator(".adm-h-pill .adm-status")).toHaveCount(1);
});

test("no leads: the list says what will appear; filtered, it says how to see every lead", async ({ page }) => {
  await signIn(page, EMPTY);
  await page.goto("/admin/leads");
  await expect(page.getByText(L.empty_all)).toBeVisible();
  await page.goto("/admin/leads?status=new");
  await expect(page.getByText(L.empty_filtered)).toBeVisible();
  await expect(page.locator(".adm-in-use").getByRole("link", { name: L.clear, exact: true })).toBeVisible();
});

test("screenshots: Leads, one lead, My activity, Audit log, Team, Settings, and no leads", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "one browser is enough for the record");
  const width = page.viewportSize()!.width;
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`c-${name}-${width}.png`), fullPage: true });
  await signIn(page, OWNER);
  await page.goto("/admin/leads");
  await expect(page.locator(".adm-count")).toBeVisible();
  await shot("leads");
  await page.goto("/admin/leads?status=new&form=contact");
  await expect(page.locator(".adm-in-use")).toBeVisible();
  await shot("leads-filtered");
  await page.goto("/admin/leads?status=contacted");
  await page.locator("main tbody tr a[href^='/admin/leads/']").first().click();
  await expect(page.getByRole("list", { name: t.lead.steps_label })).toBeVisible();
  await shot("lead");
  for (const [name, url] of [
    ["activity", "/admin/activity"],
    ["audit", "/admin/audit"],
    ["team", "/admin/team"],
    ["settings", "/admin/settings"],
  ] as const) {
    await page.goto(url);
    await expect(page.locator("h1")).toBeVisible();
    await shot(name);
  }
  await page.context().clearCookies();
  await signIn(page, EMPTY);
  await page.goto("/admin/leads");
  await expect(page.getByText(L.empty_all)).toBeVisible();
  await shot("leads-empty");
});
