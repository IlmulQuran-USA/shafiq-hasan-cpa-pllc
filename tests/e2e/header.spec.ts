import { writeFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { open, settled } from "./helpers";
import { site } from "./routes";

/*
 * The site header at 375, 768, 1081 and 1440, in Chromium and WebKit (DESIGN.md §5; owner,
 * 2026-12-17). The phone projects run 375; the desktop projects run 768, 1081 and 1440, so
 * every width runs once in each browser.
 *
 * "records": the header's measurements and a screenshot of the top of the page at each width,
 * saved with the test's output (CI keeps them as the e2e-traces artifact) for the pull request.
 *
 * "the header", at each width:
 * - its inner height (above its 1px bottom border) is 64px on phones and 80px from the tablet
 *   breakpoint, and the logo has the same space above it as below it, to the border (±0.5px);
 * - the logo is drawn from the trimmed file, so its box is the logo itself: 40px tall on phones,
 *   48px from the tablet breakpoint, as tall as the Free Consultation button, their tops in line;
 * - it stays at the top when the page scrolls, and anchors stop below it;
 * - on desktops the top bar stays on one line; nothing scrolls sideways; axe passes;
 * - the mobile menu's top row is as tall as the header; the Services menu and the search open
 *   in the right place, pass axe, and close.
 */

const WIDTHS = [375, 768, 1081, 1440] as const;

/** The widths this project runs: 375 in the phone projects, the three wider ones in the desktop projects. */
const widthsFor = (projectWidth: number) => WIDTHS.filter((w) => (projectWidth <= 760 ? w <= 760 : w > 760));

/** The firm's untrimmed file has a 6px empty margin on every side of its 1021×268 (DESIGN.md §2). */
const OLD_FILE = { name: "shafiq-hasan-cpa-logo.png", height: 268, margin: 6 };

/** Open Home at this width, with the logo loaded, the fonts in place and nothing moving. */
async function openAt(page: Page, width: number) {
  if (page.viewportSize()!.width !== width) await page.setViewportSize({ width, height: 900 });
  await open(page, "/");
  const logo = page.locator("header.site-header a[href='/'] img");
  await expect.poll(() => logo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  await page.evaluate(() => document.fonts.ready);
  await settled(page);
}

/**
 * Every size in CSS pixels, relative to the header's top edge. `inner` is the height above the
 * bottom border; the gaps are from the logo's box to the header's top edge and to its border.
 * `visible…` is the logo itself: with the untrimmed file, its box less the file's empty margin.
 */
async function measure(page: Page) {
  return page.evaluate(
    ({ label, old }) => {
      const header = document.querySelector<HTMLElement>("header.site-header")!;
      const h = header.getBoundingClientRect();
      const style = getComputedStyle(header);
      const border = parseFloat(style.borderBottomWidth);
      const inner = h.height - border - parseFloat(style.borderTopWidth);
      const img = header.querySelector<HTMLImageElement>("a[href='/'] img")!;
      const logo = img.getBoundingClientRect();
      const untrimmed = decodeURIComponent(img.currentSrc).includes(old.name);
      const margin = untrimmed ? (logo.height * old.margin) / old.height : 0;
      const button = [...header.querySelectorAll<HTMLAnchorElement>("a")].find(
        (a) => a.textContent?.trim() === label && a.checkVisibility(),
      );
      const b = button?.getBoundingClientRect();
      const r = (n: number) => Math.round(n * 100) / 100;
      return {
        width: document.documentElement.clientWidth,
        file: (decodeURIComponent(img.currentSrc).match(/shafiq-hasan-cpa-logo[^/?&]*\.png/) ?? [""])[0],
        outer: r(h.height),
        inner: r(inner),
        border: r(border),
        logo: { width: r(logo.width), height: r(logo.height), top: r(logo.top - h.top), bottom: r(h.top + inner - logo.bottom) },
        visible: {
          height: r(logo.height - 2 * margin),
          top: r(logo.top - h.top + margin),
          bottom: r(h.top + inner - logo.bottom + margin),
        },
        button: b ? { height: r(b.height), top: r(b.top - h.top), bottom: r(h.top + inner - b.bottom) } : null,
        sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    },
    { label: site.nav_button.label as string, old: OLD_FILE },
  );
}

/** The top of the page down to the header's bottom border: the top bar (desktops) and the header. */
async function shoot(page: Page, name: string) {
  const bottom = await page.locator("header.site-header").evaluate((el) => el.getBoundingClientRect().bottom);
  const width = page.viewportSize()!.width;
  await page.screenshot({ path: test.info().outputPath(name), clip: { x: 0, y: 0, width, height: Math.ceil(bottom) } });
}

test.describe("records", () => {
  for (const width of WIDTHS) {
    test(`${width}px: the header's sizes and a screenshot`, async ({ page, viewport, browserName }) => {
      test.skip(!widthsFor(viewport!.width).includes(width), `${width}px runs in the other project of this browser`);
      await openAt(page, width);
      const sizes = await measure(page);
      await shoot(page, `header-${width}-${browserName}.png`);
      // Written beside the screenshot, so both reach the e2e-traces artifact.
      writeFileSync(test.info().outputPath(`header-${width}-${browserName}.json`), JSON.stringify(sizes, null, 2));
      test.info().annotations.push({ type: `header ${width}px`, description: JSON.stringify(sizes) });
      expect(sizes.width).toBe(width);
    });
  }
});

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** axe (WCAG 2.0 to 2.2, A and AA) on the given parts of the page: no violation of any impact. */
async function expectNoAxeViolations(page: Page, where: string, parts: string[]) {
  let axe = new AxeBuilder({ page }).withTags(AXE_TAGS);
  for (const part of parts) axe = axe.include(part);
  const { violations } = await axe.analyze();
  const found = violations.map((v) => `[${v.impact}] ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(found, where).toEqual([]);
}

const isOpen = (page: Page, id: string) => page.locator(`#${id}`).evaluate((el) => el.matches(":popover-open"));
const box = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom, right: r.right };
  });
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** Within half a pixel. */
const near = (a: number, b: number, what: string) => expect(Math.abs(a - b), `${what}: ${a} and ${b}`).toBeLessThanOrEqual(0.5);

test.describe("the header", () => {
  for (const width of WIDTHS) {
    const phone = width <= 760;
    const inner = phone ? 64 : 80;
    const logoH = phone ? 40 : 48;

    test(`${width}px: ${inner}px inside, as much space above the logo as below, the logo ${logoH}px${phone ? "" : " like the button"}`, async ({
      page,
      viewport,
    }) => {
      test.skip(!widthsFor(viewport!.width).includes(width), `${width}px runs in the other project of this browser`);
      await openAt(page, width);
      const s = await measure(page);

      expect(s.file, "the trimmed logo file").toBe("shafiq-hasan-cpa-logo-v2.png");
      near(s.inner, inner, "inner height");
      expect(s.border, "bottom border").toBe(1);
      near(s.outer, inner + 1, "height with the border");
      near(s.logo.height, logoH, "logo height");
      near(s.logo.top, s.logo.bottom, "space above and below the logo");
      // The file has no empty margin, so the box is the logo itself.
      expect(s.visible).toEqual({ height: s.logo.height, top: s.logo.top, bottom: s.logo.bottom });
      if (phone) {
        expect(s.button, "Free Consultation is in the bottom bar on phones").toBeNull();
      } else {
        expect(s.button, "the Free Consultation button").not.toBeNull();
        near(s.logo.height, s.button!.height, "logo and button heights");
        near(s.logo.top, s.button!.top, "logo and button tops");
        near(s.button!.top, s.button!.bottom, "space above and below the button");
      }
      expect(s.sideways, "sideways scroll").toBeLessThanOrEqual(0);

      // Anchors and focused elements stop below the header (scroll-padding-top).
      const padding = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop));
      expect(padding, "scroll-padding-top").toBeGreaterThan(s.outer);

      // Desktops: the top bar stays on one line, inside its own height.
      if (width >= 1081) {
        const bar = await box(page, ".top-bar");
        const links = await page.locator(".top-bar a").evaluateAll((els) =>
          els.map((el) => {
            const r = el.getBoundingClientRect();
            return { top: r.top, bottom: r.bottom };
          }),
        );
        expect(Math.max(...links.map((l) => l.bottom)), "top bar links inside the bar").toBeLessThanOrEqual(bar.bottom + 0.5);
        expect(Math.max(...links.map((l) => l.top)) - Math.min(...links.map((l) => l.top)), "one line").toBeLessThan(4);
      }

      await expectNoAxeViolations(page, `header at ${width}px`, width >= 1081 ? [".top-bar", "header.site-header"] : ["header.site-header"]);

      // Sticky: still at the top, the same height, once the page has scrolled.
      await page.evaluate(() => window.scrollTo({ top: 1200, behavior: "instant" }));
      await settled(page);
      const scrolled = await box(page, "header.site-header");
      near(scrolled.y, 0, "header top after scrolling");
      near(scrolled.height, s.outer, "header height after scrolling");
    });

    test(`${width}px: ${phone || width <= 1080 ? "the menu" : "the Services menu"} and the search open in the right place`, async ({
      page,
      viewport,
    }) => {
      test.skip(!widthsFor(viewport!.width).includes(width), `${width}px runs in the other project of this browser`);
      await openAt(page, width);
      const header = await box(page, "header.site-header");
      // The window's own size, without a scroll bar where the browser draws one.
      const [vw, vh] = await page.evaluate(() => [document.documentElement.clientWidth, window.innerHeight]);

      // Search: drops in across the top of the window.
      await page.locator('header.site-header button[popovertarget="site-search"]').click();
      await expect.poll(() => isOpen(page, "site-search")).toBe(true);
      await settled(page);
      const search = await box(page, "#site-search");
      near(search.x, 0, "search left");
      near(search.y, 0, "search top");
      near(search.width, vw, "search width");
      expect(search.height, "search height").toBeGreaterThan(48);
      expect(search.bottom, "search inside the window").toBeLessThanOrEqual(vh + 0.5);
      await expectNoAxeViolations(page, `search at ${width}px`, ["#site-search"]);
      await page.keyboard.press("Escape");
      await expect.poll(() => isOpen(page, "site-search")).toBe(false);

      if (width <= 1080) {
        // The full-screen menu: its top row is as tall as the header, border included.
        await page.locator('header.site-header button[popovertarget="mobile-menu"]').click();
        await expect.poll(() => isOpen(page, "mobile-menu")).toBe(true);
        await settled(page);
        const sheet = await box(page, "#mobile-menu");
        near(sheet.x, 0, "menu left");
        near(sheet.y, 0, "menu top");
        near(sheet.width, vw, "menu width");
        const row = await box(page, "#mobile-menu > div:first-child");
        near(row.height, header.height, "menu top row and header heights");
        const rowInner = await page
          .locator("#mobile-menu > div:first-child")
          .evaluate((el) => el.getBoundingClientRect().height - parseFloat(getComputedStyle(el).borderBottomWidth));
        near(rowInner, inner, "menu top row inner height");
        // The close button sits where the menu button was.
        const close = await box(page, '#mobile-menu button[popovertargetaction="hide"]');
        near(close.y - row.y, (inner - close.height) / 2, "close button centred in the row");
        await expectNoAxeViolations(page, `menu at ${width}px`, ["#mobile-menu"]);
        await page.locator('#mobile-menu button[popovertargetaction="hide"]').click();
        await expect.poll(() => isOpen(page, "mobile-menu")).toBe(false);
      } else {
        // Services: the panel opens below its button, inside the window.
        const toggle = page.locator('button[popovertarget="services-menu"]');
        await toggle.click();
        await expect.poll(() => isOpen(page, "services-menu")).toBe(true);
        await settled(page);
        const panel = await box(page, "#services-menu");
        const button = await box(page, 'button[popovertarget="services-menu"]');
        if (await page.evaluate(() => CSS.supports("anchor-name: --a")))
          expect(panel.y, "below its button").toBeGreaterThanOrEqual(button.bottom - 1);
        expect(panel.y, "below the header's top").toBeGreaterThanOrEqual(header.y);
        expect(panel.x).toBeGreaterThanOrEqual(0);
        expect(panel.right).toBeLessThanOrEqual(vw + 1);
        expect(panel.bottom).toBeLessThanOrEqual(vh + 1);
        await expectNoAxeViolations(page, `Services menu at ${width}px`, ["#services-menu"]);
        await page.keyboard.press("Escape");
        await expect.poll(() => isOpen(page, "services-menu")).toBe(false);
      }
      expect(await sideways(page), "sideways scroll").toBeLessThanOrEqual(0);
    });
  }
});
