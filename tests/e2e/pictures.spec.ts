import { writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { open, settled } from "./helpers";
import { PUBLIC_ROUTES } from "./routes";

/*
 * Records for "larger pictures, level with their text" (the owner, 2026-12-18). Nothing
 * here is a check; tests/e2e/site-polish.spec.ts and photos.spec.ts hold those. In
 * Chromium only, at 375 (the phone project) and 768, 1081 and 1440 (the desktop project),
 * on every public page it saves:
 * - pictures-<width>.json: each picture slot drawn on the page, its box, the box of the
 *   text beside it (the other column of the same grid), the file the browser chose and
 *   its width and bytes, and how much of the file's width and height the box shows;
 * - pictures-<page>-<n>-<width>.png: a screenshot of each section that holds a picture.
 * CI keeps them with the test output (the e2e-traces artifact), for the pull request.
 */
const WIDTHS = [375, 768, 1081, 1440] as const;
const widthsFor = (projectWidth: number) => WIDTHS.filter((w) => (projectWidth <= 760 ? w <= 760 : w > 760));

/** The scroll reveal is CSS scroll-driven; a full shot would catch it half way. Off, element by element. */
async function showAll(page: Page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>(".reveal, .reveal-group > *, .reveal-group-phone > *")) {
      el.style.setProperty("animation", "none", "important");
    }
  });
}

test("pictures beside text: boxes, files and screenshots on every public page", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Recorded once per width, in Chromium.");
  test.setTimeout(600_000);
  for (const width of widthsFor(page.viewportSize()!.width)) {
    if (page.viewportSize()!.width !== width) await page.setViewportSize({ width, height: 900 });
    const rows: unknown[] = [];
    for (const route of PUBLIC_ROUTES) {
      await open(page, route.path);
      await showAll(page);
      const slots = page.locator("main .section-media");
      const count = await slots.count();
      for (let i = 0; i < count; i++) {
        const slot = slots.nth(i);
        if (!(await slot.isVisible())) continue;
        await slot.scrollIntoViewIfNeeded();
        const img = slot.locator("img");
        if (await img.count()) {
          await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
        }
        await settled(page);
        const row = await slot.evaluate((el) => {
          const r = (e: Element) => {
            const b = e.getBoundingClientRect();
            return { top: Math.round(b.top + scrollY), height: Math.round(b.height), left: Math.round(b.left), width: Math.round(b.width) };
          };
          // The text column: the other child of the nearest grid that holds the picture.
          let column: Element = el;
          while (column.parentElement && getComputedStyle(column.parentElement).display !== "grid") column = column.parentElement;
          const grid = column.parentElement;
          const text = grid ? [...grid.children].find((c) => c !== column && c.getBoundingClientRect().height > 0) : undefined;
          const image = el.querySelector("img");
          const src = image?.currentSrc ?? "";
          const url = src ? new URL(src, location.href) : null;
          const file = url?.searchParams.get("url") ?? url?.pathname ?? "";
          const servedWidth = Number(url?.searchParams.get("w") ?? 0);
          const entry = src ? (performance.getEntriesByName(src)[0] as PerformanceResourceTiming | undefined) : undefined;
          const bytes = entry ? entry.encodedBodySize : null;
          const nat = image ? { w: image.naturalWidth, h: image.naturalHeight } : null;
          const box = r(el);
          // How much of the file the box shows (object-fit: cover): the share of its width and height.
          let shown = null;
          if (nat && nat.w && box.width && box.height) {
            const scale = Math.max(box.width / nat.w, box.height / nat.h);
            shown = { width: +(box.width / (nat.w * scale)).toFixed(3), height: +(box.height / (nat.h * scale)).toFixed(3) };
          }
          return {
            className: el.className,
            section: el.closest("section")?.getAttribute("data-section") ?? el.closest("section")?.className ?? "",
            box,
            text: text ? r(text) : null,
            file,
            servedWidth,
            bytes,
            natural: nat,
            shown,
            objectPosition: image ? getComputedStyle(image).objectPosition : "",
            sizes: image?.getAttribute("sizes") ?? "",
            loading: image?.getAttribute("loading") ?? "",
          };
        });
        rows.push({ page: route.path, n: i, ...row });
        const section = slot.locator("xpath=ancestor::section[1]");
        await section.screenshot({
          path: test.info().outputPath(`pictures-${route.key.replace(/\//g, "-")}-${i}-${width}.png`),
          animations: "disabled",
        });
      }
    }
    writeFileSync(test.info().outputPath(`pictures-${width}.json`), JSON.stringify(rows, null, 2));
  }
});
