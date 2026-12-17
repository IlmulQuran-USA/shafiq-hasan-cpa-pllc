import { writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { adminText as t, adminUse, GOOD_CODE, passwordStep } from "./admin-helpers";
import { open, settled } from "./helpers";
import { site } from "./routes";

/*
 * Records for the font change (owner, 2026-12-17: Plus Jakarta Sans everywhere). Nothing
 * here is a check of the design; the other specs hold those. In Chromium only, it saves:
 * - a full-page screenshot of each page below, and one of the footer, at 375 (the phone
 *   project) and at 768, 1081 and 1440 (the desktop project); and the open mobile menu
 *   at 375 and 768 (it is replaced by the menu bar from 1081);
 * - fonts.json: every font file the pages' CSS declares, its size, and which were loaded;
 * - tabular.json: whether digits in the admin's tabular figures are all one width;
 * - sideways.json: how far each page scrolls sideways at each width (0 is right).
 * CI keeps them with the test output (the e2e-traces artifact), for the pull request.
 */

const WIDTHS = [375, 768, 1081, 1440] as const;
const widthsFor = (projectWidth: number) => WIDTHS.filter((w) => (projectWidth <= 760 ? w <= 760 : w > 760));

const PAGES = [
  ["home", "/"],
  ["about", "/about"],
  ["services", "/services"],
  ["service-tax", "/services/tax"],
  ["contact", "/contact"],
  ["privacy", "/privacy"],
  ["thank-you", "/thank-you"],
] as const;

/* The scroll reveal is CSS scroll-driven (globals.css §6): what is below the window at the
   moment of a full-page shot is at its start (transparent). The shots turn it off on each
   element (a <style> would be refused by the public pages' style-src 'self'). */
async function showAll(page: Page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>(".reveal, .reveal-group > *, .eyebrow-reveal .eyebrow-dash")) {
      el.style.setProperty("animation", "none", "important");
    }
  });
}

async function shot(page: Page, name: string, width: number) {
  await page.evaluate(() => document.fonts.ready);
  await showAll(page);
  await page.screenshot({ path: test.info().outputPath(`font-${name}-${width}.png`), fullPage: true });
}

test.describe("font records", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Recorded once per width, in Chromium.");
  test.describe.configure({ timeout: 240_000 });

  test("public pages and the footer", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const sideways: Record<string, number> = {};
    for (const width of widthsFor(page.viewportSize()!.width)) {
      await page.setViewportSize({ width, height: 900 });
      for (const [name, url] of PAGES) {
        await open(page, url);
        await settled(page);
        sideways[`${name}-${width}`] = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        await shot(page, name, width);
        if (name === "home" && width < 1081) {
          await page.getByRole("button", { name: site.ui.menu_open }).click();
          await expect(page.locator("#mobile-menu")).toBeVisible();
          await page.waitForTimeout(300);
          await page.screenshot({ path: test.info().outputPath(`font-menu-${width}.png`) });
          await page.keyboard.press("Escape");
          await expect(page.locator("#mobile-menu")).toBeHidden();
        }
        if (name === "home") {
          const footer = page.locator("footer").last();
          await footer.scrollIntoViewIfNeeded();
          await showAll(page);
          await footer.screenshot({ path: test.info().outputPath(`font-footer-${width}.png`) });
        }
      }
    }
    writeFileSync(test.info().outputPath("sideways.json"), JSON.stringify(sideways, null, 2));

    // Every font file the CSS declares, with its size, and the ones this page loaded.
    await open(page, "/");
    const declared = await page.evaluate(() => {
      const urls = new Set<string>();
      for (const sheet of [...document.styleSheets]) {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of [...rules]) {
          if (rule instanceof CSSFontFaceRule) {
            const m = rule.style.getPropertyValue("src").match(/url\("?([^")]+)"?\)/);
            // Relative to the stylesheet, not the page.
            if (m) urls.add(new URL(m[1], sheet.href ?? location.href).href);
          }
        }
      }
      return [...urls];
    });
    const loaded = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .map((e) => e.name)
        .filter((n) => /\.woff2?(\?|$)/.test(n)),
    );
    const files = [];
    for (const url of declared) {
      const body = await (await page.request.get(url)).body();
      files.push({ file: new URL(url).pathname.split("/").pop(), bytes: body.length, loadedOnHome: loaded.includes(url) });
    }
    const preload = await page.locator("link[rel=preload][as=font]").evaluateAll((els) => els.length);
    writeFileSync(
      test.info().outputPath("fonts.json"),
      JSON.stringify({ files, totalBytes: files.reduce((s, f) => s + f.bytes, 0), preloaded: preload }, null, 2),
    );
  });
});

test.describe("font records, admin", () => {
  test.use(adminUse);
  test.skip(({ browserName }) => browserName !== "chromium", "Recorded once per width, in Chromium.");
  test.describe.configure({ timeout: 240_000 });

  test("sign-in, the code boxes, the Dashboard, Leads and one lead", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const widths = widthsFor(page.viewportSize()!.width);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await page.context().clearCookies();
      await passwordStep(page, "staff@example.test");
      await expect(page.getByRole("heading", { level: 1, name: t.code.title })).toBeVisible();
      await shot(page, "admin-code", width);
      await page.getByRole("textbox", { name: t.code.label }).fill(GOOD_CODE);
      await shot(page, "admin-code-filled", width);
      await page.getByRole("button", { name: t.code.button }).click();
      await expect(page).toHaveURL(/\/admin$/);
      await expect(page.getByRole("region", { name: t.dashboard.recent.title })).toBeVisible();
      await shot(page, "admin-dashboard", width);
      await page.goto("/admin/leads");
      await expect(page.getByRole("heading", { level: 1, name: t.leads.title })).toBeVisible();
      await shot(page, "admin-leads", width);
      const href = await page.locator("main tbody tr a[href^='/admin/leads/']").first().getAttribute("href");
      await page.goto(href!);
      await expect(page.locator("main h1")).toBeVisible();
      await shot(page, "admin-lead", width);
    }
    // The sign-in screen itself, signed out.
    await page.context().clearCookies();
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/admin/login");
      await expect(page.locator("form[data-ready]")).toHaveCount(1);
      await shot(page, "admin-sign-in", width);
    }

    // Tabular figures: with them, every digit is one width in the admin's number font.
    await page.goto("/admin/login");
    const tabular = await page.evaluate(() => {
      const span = document.createElement("span");
      span.style.fontVariantNumeric = "tabular-nums";
      span.style.fontFamily = getComputedStyle(document.body).fontFamily;
      span.style.fontSize = "32px";
      span.style.fontWeight = "700";
      span.style.position = "absolute";
      document.body.append(span);
      const widths: Record<string, number> = {};
      for (const d of "0123456789") {
        span.textContent = d.repeat(10);
        widths[d] = Math.round(span.getBoundingClientRect().width * 100) / 100;
      }
      span.remove();
      return { family: getComputedStyle(document.body).fontFamily, widths, allEqual: new Set(Object.values(widths)).size === 1 };
    });
    writeFileSync(test.info().outputPath("tabular.json"), JSON.stringify(tabular, null, 2));
  });
});
