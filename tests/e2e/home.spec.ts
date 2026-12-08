import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { isPhone, revealed, settled, stuckOnFirstScreen } from "./helpers";

/*
 * The Home page against the production build, in preview mode (the default
 * CONTENT_MODE): every section of content/pages/index.json, the first screen, the
 * scroll reveals, the FAQ, the form that cannot send yet, and the page's layout at
 * phone and desktop widths. Measurements wait for motion to finish (./helpers.ts).
 */

const home = JSON.parse(readFileSync(path.join(process.cwd(), "content/pages/index.json"), "utf8")) as {
  sections: { type: string; review?: string; hide_if_todo?: boolean }[];
};

async function open(page: Page, errors: string[] = []) {
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  return errors;
}

/** Scroll through the whole page so every reveal has played, then back to the top. */
async function scrollThrough(page: Page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += 300) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
  }
}

test("every section of index.json, in order, with its own title and one H1", async ({ page }) => {
  await open(page);
  await expect(page).toHaveTitle("Dallas CPA for Individuals & Small Business | Shafiq Hasan CPA");
  const types = await page.locator("main [data-section]").evaluateAll((els) => els.map((el) => el.getAttribute("data-section")));
  expect(types).toEqual(home.sections.map((s) => s.type));
  await expect(page.locator("main h1")).toHaveCount(1);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/$|shafiqhasancpa\.com$/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /opengraph-image\.png$/);
  // Preview mode: a blue note on each section awaiting review, and on Reviews the hidden-on-live note.
  await expect(page.getByText(/^Needs review before publishing:/)).toHaveCount(home.sections.filter((s) => s.review).length);
  await expect(page.getByText("hidden on the live site until the yellow items are filled")).toHaveCount(1);
  // The CTA band follows the sections (index.json has no "no_cta").
  await expect(page.locator("[data-cta-band] h2")).toBeVisible();
});

test("the first screen is there at once: nothing in the hero animates in", async ({ page }) => {
  await open(page);
  const hero = page.locator('[data-section="hero"]');
  await expect(hero.locator("h1")).toBeInViewport();
  const moving = await hero.evaluate((el) => el.getAnimations({ subtree: true }).length);
  expect(moving).toBe(0);
  expect(await hero.locator("h1").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  // The main call to action and the phone number are on the first screen.
  await expect(hero.getByRole("link", { name: "Free Consultation" })).toBeInViewport();
  await expect(hero.getByRole("link", { name: /Call 214-256-4111/ })).toHaveAttribute("href", "tel:+12142564111");
  // Whatever peeks in under the hero is fully there too, not stuck mid-fade.
  expect(await stuckOnFirstScreen(page)).toEqual([]);
});

test("sections fade in as they are scrolled to, and end fully visible", async ({ page }) => {
  await open(page);
  for (const selector of [
    '[data-section="text"] .section-header',
    '[data-section="cards"] .card-grid > li >> nth=5',
    '[data-section="icon_grid"] .industry-tile >> nth=9',
    '[data-section="steps"] .step >> nth=3',
    '[data-section="faq"] .faq-item >> nth=4',
  ]) {
    const el = page.locator(selector);
    await revealed(el);
    expect(await el.evaluate((node) => getComputedStyle(node).opacity), selector).toBe("1");
    await expect(el, selector).toBeInViewport();
  }
});

test("no horizontal overflow; tap targets are large enough", async ({ page }) => {
  await open(page);
  await scrollThrough(page);
  await settled(page);
  const result = await page.evaluate((phone) => {
    const vw = document.documentElement.clientWidth;
    const min = phone ? 44 : 24;
    const small = [...document.querySelectorAll("main a, main button, main summary, main input:not([type=hidden]), main select, main textarea")]
      .filter((el) => !el.closest("[hidden]"))
      .map((el) => {
        // A card's title link covers the whole card; a radio's tap area is its label row.
        const target = el.closest(".card:has(.card-link)") ?? el.closest("label") ?? el;
        const r = target.getBoundingClientRect();
        return { el: `${el.tagName} ${(el.textContent ?? "").trim().slice(0, 30)}`, w: r.width, h: r.height };
      })
      .filter((t) => t.w < min || t.h < min);
    return { scrollWidth: document.documentElement.scrollWidth, vw, small };
  }, isPhone(page));
  expect(result.scrollWidth).toBeLessThanOrEqual(result.vw);
  expect(result.small).toEqual([]);
});

test("FAQ: an answer opens and closes, by mouse and by keyboard", async ({ page }) => {
  await open(page);
  const item = page.locator('[data-section="faq"] details').first();
  await revealed(item);
  const question = item.locator("summary");
  const answer = item.locator(".faq-answer");

  await question.click();
  await expect(item).toHaveAttribute("open", "");
  await settled(page);
  await expect(answer).toBeVisible();
  await question.click();
  await expect(item).not.toHaveAttribute("open", "");

  await question.focus();
  await page.keyboard.press("Enter");
  await expect(item).toHaveAttribute("open", "");
  await page.keyboard.press("Enter");
  await expect(item).not.toHaveAttribute("open", "");
});

test("the form: labelled fields, and nothing can be sent before Phase 4", async ({ page }) => {
  const requests: string[] = [];
  await open(page);
  const form = page.locator('[data-section="contact_form"] form');
  await revealed(form.getByRole("textbox", { name: "Name" }));

  for (const name of ["Name", "Email", "Phone"]) await expect(form.getByRole("textbox", { name })).toHaveAttribute("required", "");
  await expect(form.getByRole("combobox", { name: "Service needed" })).toHaveAttribute("required", "");
  await expect(form.getByRole("group", { name: /Preferred contact/ }).getByRole("radio")).toHaveCount(3);
  await expect(form.getByRole("textbox", { name: "Message" })).toBeVisible();
  const send = form.getByRole("button", { name: "Send Message" });
  await expect(send).toBeDisabled();
  await expect(page.getByText("[Sending is connected in Phase 4]")).toBeVisible();

  // Filled in and Enter pressed: no request, and nothing in the address bar.
  page.on("request", (r) => r.method() !== "GET" && requests.push(`${r.method()} ${r.url()}`));
  await form.getByRole("textbox", { name: "Name" }).fill("Test Visitor");
  await form.getByRole("textbox", { name: "Email" }).fill("visitor@example.com");
  await form.getByRole("textbox", { name: "Phone" }).fill("555-0100");
  await form.getByRole("combobox", { name: "Service needed" }).selectOption("Tax Services");
  await form.getByRole("radio", { name: "Email" }).check();
  await form.getByRole("textbox", { name: "Phone" }).press("Enter");
  await page.waitForTimeout(300);
  expect(new URL(page.url()).search).toBe("");
  expect(requests).toEqual([]);
});

test("phones: Client Login is in the menu", async ({ page }) => {
  test.skip(!isPhone(page), "the top bar shows Client Login on wider screens");
  await open(page);
  await page.locator('button[popovertarget="mobile-menu"]:not([popovertargetaction])').click();
  await settled(page);
  const login = page.locator("#mobile-menu").getByRole("link", { name: /Client Login/ });
  await expect(login).toBeVisible();
  await expect(login).toHaveAttribute("target", "_blank");
  await expect(login).toHaveAttribute("href", /^https:\/\//);
});

test("no console errors or failed requests while scrolling the whole page", async ({ page }) => {
  const errors = await open(page);
  await scrollThrough(page);
  await settled(page);
  expect(errors).toEqual([]);
});
