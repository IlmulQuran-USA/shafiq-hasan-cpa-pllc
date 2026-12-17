import { writeFileSync } from "node:fs";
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
