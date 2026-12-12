import AxeBuilder from "@axe-core/playwright";
import { test, type Page } from "@playwright/test";
import { adminText as t, adminUse, expect, GOOD_CODE, passwordStep, signIn } from "./admin-helpers";
import { stubTurnstile } from "./helpers";

/*
 * The admin with a keyboard and a screen reader: axe (WCAG 2 A and AA) on every
 * screen, the tab order of the sign-in form, the skip link, and no sideways scrolling.
 */
test.use(adminUse);
test.describe.configure({ timeout: 180_000 });

/*
 * The Tab-order checks run in Chromium only: WebKit, like Safari, skips links on Tab
 * unless the person turns that on in the browser's settings, which a page cannot change.
 * The axe and layout checks run in every browser.
 */

async function noAxeViolations(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const found = violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(found, screen).toEqual([]);
}

async function noSidewaysScroll(page: Page, screen: string) {
  const wider = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wider, screen).toBeLessThanOrEqual(0);
}

test("sign-in screens: no axe violations, keyboard order, no sideways scroll", async ({ page, browserName }) => {
  await stubTurnstile(page);
  await page.goto("/admin/login");
  await expect(page.locator("form[data-ready]")).toHaveCount(1);
  await expect(page.locator("[data-turnstile-stub=rendered]")).toHaveCount(1);
  await noAxeViolations(page, "sign-in");
  await noSidewaysScroll(page, "sign-in");

  // Email, password, the button, then "forgot": in reading order.
  if (browserName === "chromium") {
    await page.getByRole("textbox", { name: t.sign_in.email }).focus();
    await page.keyboard.press("Tab");
    await expect(page.locator("input[name=password]")).toBeFocused();
    const order: string[] = [];
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab");
      order.push(
        await page.evaluate(() => document.activeElement?.textContent?.trim() ?? document.activeElement?.tagName ?? ""),
      );
    }
    expect(order.indexOf(t.sign_in.button)).toBeGreaterThanOrEqual(0);
    expect(order.indexOf(t.sign_in.forgot)).toBeGreaterThan(order.indexOf(t.sign_in.button));
  }

  // An error is announced and visible to axe as well.
  await page.getByRole("button", { name: t.sign_in.button }).click();
  await expect(page.getByText(t.sign_in.errors.email)).toBeVisible();
  await noAxeViolations(page, "sign-in with an error");

  await page.goto("/admin/login?view=forgot");
  await expect(page.locator("form[data-ready]")).toHaveCount(1);
  await noAxeViolations(page, "forgot");

  await page.goto("/admin/auth/confirm?token_hash=inv_a11y_1&type=invite");
  await expect(page.locator("form[data-ready]")).toHaveCount(1);
  await noAxeViolations(page, "confirm");

  await passwordStep(page, `enrol-a11y-${test.info().project.name}-${test.info().retry}@example.test`);
  await expect(page.getByRole("heading", { level: 1, name: t.enrol.title })).toBeVisible();
  await noAxeViolations(page, "first-time set-up");
  await noSidewaysScroll(page, "first-time set-up");

  await page.context().clearCookies();
  await passwordStep(page, "staff@example.test");
  await expect(page.getByRole("heading", { level: 1, name: t.code.title })).toBeVisible();
  await page.getByRole("textbox", { name: t.code.label }).fill("000000");
  await page.getByRole("button", { name: t.code.button }).click();
  await expect(page.getByText(t.code.errors.wrong)).toBeVisible();
  await noAxeViolations(page, "code with an error");
  await page.getByRole("textbox", { name: t.code.label }).fill(GOOD_CODE);
  await page.getByRole("button", { name: t.code.button }).click();
  await expect(page).toHaveURL(/\/admin\/leads$/);
});

test("signed-in screens: no axe violations, the skip link, no sideways scroll", async ({ page, browserName }) => {
  await signIn(page);
  await noAxeViolations(page, "leads");
  await noSidewaysScroll(page, "leads");

  // The first Tab reaches the skip link; it moves focus to the page's content.
  const skip = page.getByRole("link", { name: t.header.skip });
  if (browserName === "chromium") {
    await page.keyboard.press("Tab");
    await expect(skip).toBeFocused();
  } else {
    await skip.focus();
  }
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("main#main")).toBeFocused();

  await page.goto("/admin/leads?status=spam");
  await noAxeViolations(page, "leads, filtered");
  await page.goto("/admin/leads?status=booked&page=9");
  await expect(page.getByText(t.leads.past_end)).toBeVisible();
  await noAxeViolations(page, "leads, past the last page");

  // The lead whose name is one long formula-like word: it wraps, nothing scrolls sideways.
  await page.goto("/admin/leads");
  await page.getByRole("link", { name: /HYPERLINK/ }).click();
  await expect(page.locator(".adm-lead:visible")).toBeVisible();
  await noAxeViolations(page, "one lead");
  await noSidewaysScroll(page, "one lead");

  await page.goto("/admin/audit");
  await expect(page.getByRole("heading", { level: 1, name: t.audit.title })).toBeVisible();
  await noAxeViolations(page, "audit log");
  await noSidewaysScroll(page, "audit log");

  await page.goto(`/admin/leads/${crypto.randomUUID()}`);
  await expect(page.getByRole("heading", { level: 1, name: t.lead.not_found_title })).toBeVisible();
  await noAxeViolations(page, "lead not found");
});

test("Stage 5 screens: Team, its dialog, Settings, the set-up page, the reminder", async ({ page }) => {
  const me = `team-a11y-${test.info().project.name}-${test.info().retry}@example.test`;
  await signIn(page, me);
  await page.goto("/admin/team");
  await expect(page.getByRole("heading", { level: 1, name: t.team.title })).toBeVisible();
  await noAxeViolations(page, "team");
  await noSidewaysScroll(page, "team");

  const invite = page.getByRole("button", { name: t.team.invite_button });
  await expect(invite).toHaveAttribute("data-ready", "");
  await invite.click();
  const dialog = page.getByRole("dialog", { name: t.team.invite.title });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: t.team.invite.submit }).click();
  await expect(dialog.getByText(t.team.errors.email)).toBeVisible();
  await noAxeViolations(page, "team, invite dialog with an error");
  await dialog.getByRole("button", { name: t.owner.cancel }).click();

  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { level: 1, name: t.settings.title })).toBeVisible();
  await noAxeViolations(page, "settings, owner");
  await noSidewaysScroll(page, "settings, owner");

  // A staff member signed in on the password alone (the Optional rule): the reminder and the set-up page.
  await page.context().clearCookies();
  await passwordStep(page, `opt-a11y-${test.info().project.name}-${test.info().retry}@example.test`);
  await expect(page).toHaveURL(/\/admin$/);
  await noAxeViolations(page, "Dashboard with the reminder");
  await page.goto("/admin/settings/authenticator");
  await expect(page.getByRole("heading", { level: 1, name: t.settings.enrol.title })).toBeVisible();
  await noAxeViolations(page, "set-up from Settings");
  await noSidewaysScroll(page, "set-up from Settings");
});

test("Stage 6 screen: Visitors, staff, at every period", async ({ page }) => {
  await signIn(page, "helper@example.test");
  for (const range of ["", "?range=7", "?range=365"]) {
    await page.goto(`/admin/visitors${range}`);
    await expect(page.getByRole("heading", { level: 1, name: t.visitors.title })).toBeVisible();
    await noAxeViolations(page, `visitors ${range || "30 days"}`);
    await noSidewaysScroll(page, `visitors ${range || "30 days"}`);
  }
});

test("Stage 7 screen: the Dashboard, owner and staff, at every period, filtered, with a table open, and empty", async ({
  page,
}) => {
  for (const email of ["staff@example.test", "helper@example.test"]) {
    await page.context().clearCookies();
    await signIn(page, email);
    for (const query of ["", "?range=90", "?range=365&form=home#recent", "?service=-#recent"]) {
      await page.goto(`/admin${query}`);
      await expect(page.getByRole("heading", { level: 1, name: t.dashboard.title })).toBeVisible();
      await noAxeViolations(page, `dashboard ${email} ${query || "30 days"}`);
      await noSidewaysScroll(page, `dashboard ${email} ${query || "30 days"}`);
    }
    await page.locator(".adm-chart-table summary").first().click();
    await expect(page.locator(".adm-chart-table table").first()).toBeVisible();
    await noAxeViolations(page, `dashboard ${email}, a chart's table open`);
    await noSidewaysScroll(page, `dashboard ${email}, a chart's table open`);
  }
  await page.context().clearCookies();
  await signIn(page, "empty@example.test");
  await page.goto("/admin");
  await expect(page.getByText(t.dashboard.empty)).toBeVisible();
  await noAxeViolations(page, "dashboard, no leads yet");
});
