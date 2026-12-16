import AxeBuilder from "@axe-core/playwright";
import { test, type Page } from "@playwright/test";
import { adminText as t, adminUse, expect, passwordStep } from "./admin-helpers";

/*
 * The 6-digit code field (DESIGN.md §7, "Code field"): one real input drawn as six
 * boxes, three, a gap, three, as wide as the button under it. Runs in Chromium and
 * WebKit at 375 and 1440 (the projects).
 */
test.use(adminUse);
test.describe.configure({ timeout: 180_000 });

const field = (page: Page) => page.getByRole("textbox", { name: t.code.label });
const boxes = (page: Page) => page.locator(".adm-otp-box");
const shown = (page: Page) => boxes(page).allTextContents();

async function codeScreen(page: Page) {
  await passwordStep(page, "staff@example.test");
  await expect(page.getByRole("heading", { level: 1, name: t.code.title })).toBeVisible();
  await expect(page.locator("form[data-ready]")).toHaveCount(1);
}

async function enrolScreen(page: Page) {
  await passwordStep(page, `enrol-code-${test.info().project.name}-${test.info().retry}@example.test`);
  await expect(page.getByRole("heading", { level: 1, name: t.enrol.title })).toBeVisible();
  await expect(page.locator("form[data-ready]")).toHaveCount(1);
}

async function noAxeViolations(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
    screen,
  ).toEqual([]);
}

/** One field, six boxes in a 3 + 3 row, as wide as the button, 44px to tap, no sideways scroll. */
async function checkShape(page: Page, button: string, screen: string) {
  // One input for every tool and screen reader; the boxes are drawing only.
  await expect(page.locator("input[name=code]")).toHaveCount(1);
  await expect(field(page)).toHaveAttribute("autocomplete", "one-time-code");
  await expect(field(page)).toHaveAttribute("inputmode", "numeric");
  await expect(page.locator(".adm-otp-boxes")).toHaveAttribute("aria-hidden", "true");
  await expect(boxes(page)).toHaveCount(6);

  const b = await Promise.all((await boxes(page).all()).map(async (box) => (await box.boundingBox())!));
  const step = (i: number) => b[i + 1].x - (b[i].x + b[i].width);
  for (const i of [0, 1, 3, 4]) expect(step(i), `${screen}: even spacing inside a group`).toBeCloseTo(step(0), 0);
  expect(step(2), `${screen}: the gap between the groups`).toBeGreaterThan(step(0) + 4);
  for (const box of b) {
    expect(box.y, `${screen}: one row`).toBeCloseTo(b[0].y, 0);
    expect(box.height, `${screen}: 44px to tap`).toBeGreaterThanOrEqual(44);
  }

  const group = (await page.locator(".adm-otp").boundingBox())!;
  const input = (await field(page).boundingBox())!;
  const submit = (await page.getByRole("button", { name: button }).boundingBox())!;
  expect(Math.abs(group.width - submit.width), `${screen}: as wide as the button`).toBeLessThanOrEqual(1);
  expect(Math.abs(group.x - submit.x), `${screen}: lined up with the button`).toBeLessThanOrEqual(1);
  expect(input.width, `${screen}: the input covers the row`).toBeCloseTo(group.width, 0);
  expect(input.height, `${screen}: the input covers the row`).toBeGreaterThanOrEqual(44);
  const wider = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wider, `${screen}: no sideways scroll`).toBeLessThanOrEqual(0);
}

test("the code screen: six boxes, three, a gap, three, as wide as the button; axe", async ({ page }) => {
  await codeScreen(page);
  await checkShape(page, t.code.button, "code");
  await noAxeViolations(page, "code");
});

test("first-time set-up: the same field, as wide as its button; axe", async ({ page }) => {
  await enrolScreen(page);
  await checkShape(page, t.enrol.button, "set-up");
  await noAxeViolations(page, "set-up");
});

test("typing: each digit in its own box, the next box marked, letters refused, six at most", async ({ page }) => {
  await codeScreen(page);
  await field(page).click();
  // The focus ring is drawn around the row (the input's own outline, outside the boxes).
  // It fades in (DESIGN.md §9), so wait for the fade rather than read it mid-way.
  await expect.poll(() => field(page).evaluate((el) => getComputedStyle(el).outlineColor)).not.toBe("rgba(0, 0, 0, 0)");
  await expect(boxes(page).nth(0)).toHaveAttribute("data-next", "");

  await page.keyboard.type("12a3");
  await expect(field(page)).toHaveValue("123");
  expect(await shown(page)).toEqual(["1", "2", "3", "", "", ""]);
  await expect(page.locator(".adm-otp-box[data-next]")).toHaveCount(1);
  await expect(boxes(page).nth(3)).toHaveAttribute("data-next", "");

  await page.keyboard.type("x-!4567");
  await expect(field(page)).toHaveValue("123456");
  expect(await shown(page)).toEqual(["1", "2", "3", "4", "5", "6"]);

  await page.keyboard.press("Backspace");
  await expect(field(page)).toHaveValue("12345");
  await expect(boxes(page).nth(5)).toHaveAttribute("data-next", "");

  // A tap on the first box or an arrow key cannot put a digit in an unseen place: the
  // caret stays at the end, where the marked box is.
  await boxes(page).nth(0).click({ force: true });
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.type("9");
  await expect(field(page)).toHaveValue("123459");
  // Selecting the whole code is shown, and typing replaces it.
  await page.keyboard.press("ControlOrMeta+a");
  await expect(page.locator(".adm-otp-boxes[data-all]")).toHaveCount(1);
  await page.keyboard.type("7");
  await expect(field(page)).toHaveValue("7");
  expect(await shown(page)).toEqual(["7", "", "", "", "", ""]);
});

test("an empty box shows a faint 0; the box for the next digit shows the caret instead; none once six digits are typed", async ({
  page,
}) => {
  /** What each box draws before its digit: '"0"' for the faint 0, "none" for nothing. */
  const zeros = () => boxes(page).evaluateAll((els) => els.map((e) => getComputedStyle(e, "::before").content));
  const ZERO = '"0"';
  await codeScreen(page);

  // Nothing typed, the field not focused: six faint 0s, muted and not bold. They are
  // drawing only: the boxes stay hidden from screen readers and the input has no placeholder.
  await field(page).evaluate((el) => (el as HTMLInputElement).blur());
  await expect.poll(zeros).toEqual([ZERO, ZERO, ZERO, ZERO, ZERO, ZERO]);
  const look = await boxes(page)
    .first()
    .evaluate((e) => {
      const s = getComputedStyle(e, "::before");
      return { color: s.color, weight: s.fontWeight };
    });
  expect(look).toEqual({ color: "rgb(100, 116, 139)", weight: "400" });
  await expect(field(page)).not.toHaveAttribute("placeholder");
  await expect(page.locator(".adm-otp-boxes")).toHaveAttribute("aria-hidden", "true");
  expect(await shown(page)).toEqual(["", "", "", "", "", ""]);
  await page.locator(".adm-otp").screenshot({ path: test.info().outputPath(`code-empty-${test.info().project.name}.png`) });

  // Focused: the first box shows the caret bar, the other five their 0.
  await field(page).click();
  await expect.poll(zeros).toEqual(["none", ZERO, ZERO, ZERO, ZERO, ZERO]);

  // Half filled: three digits, the caret in the fourth box, 0s in the last two.
  await page.keyboard.type("123");
  await expect(field(page)).toHaveValue("123");
  await expect.poll(zeros).toEqual(["none", "none", "none", "none", ZERO, ZERO]);
  await expect.poll(() => field(page).evaluate((el) => getComputedStyle(el).outlineColor)).not.toBe("rgba(0, 0, 0, 0)");
  await page.locator(".adm-otp").screenshot({ path: test.info().outputPath(`code-half-${test.info().project.name}.png`) });

  // All six digits: no 0 anywhere, focused or not.
  await page.keyboard.type("456");
  await expect(field(page)).toHaveValue("123456");
  await expect.poll(zeros).toEqual(["none", "none", "none", "none", "none", "none"]);
  await field(page).evaluate((el) => (el as HTMLInputElement).blur());
  await expect.poll(zeros).toEqual(["none", "none", "none", "none", "none", "none"]);
});

test("a paste or an auto-fill with a space fills all six boxes", async ({ page, browserName }) => {
  await codeScreen(page);
  await field(page).click();
  // What a paste or a code auto-fill puts into the field.
  await page.keyboard.insertText("123 456");
  await expect(field(page)).toHaveValue("123456");
  expect(await shown(page)).toEqual(["1", "2", "3", "4", "5", "6"]);

  await field(page).fill("98a7 65-4");
  await expect(field(page)).toHaveValue("987654");

  // A whole code pasted into a full field replaces it (Chromium: WebKit does not pass
  // clipboard data on a paste event made by a script).
  if (browserName === "chromium") {
    await field(page).evaluate((el) => {
      const data = new DataTransfer();
      data.setData("text/plain", "246 801");
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await expect(field(page)).toHaveValue("246801");
    expect(await shown(page)).toEqual(["2", "4", "6", "8", "0", "1"]);
  }
});

test("a wrong code: the error is on every box and read with the one field", async ({ page }) => {
  await codeScreen(page);
  await field(page).fill("000000");
  await page.getByRole("button", { name: t.code.button }).click();
  await expect(page.getByText(t.code.errors.wrong)).toBeVisible();
  await expect(field(page)).toHaveAttribute("aria-invalid", "true");
  await expect(field(page)).toHaveAccessibleDescription(t.code.errors.wrong);
  const errorColor = await page.locator(".field-error").evaluate((el) => getComputedStyle(el).color);
  for (const box of await boxes(page).all()) {
    expect(await box.evaluate((el) => getComputedStyle(el).borderTopColor)).toBe(errorColor);
  }
  await noAxeViolations(page, "code with an error");
});
