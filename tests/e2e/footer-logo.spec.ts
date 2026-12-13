import { expect, test, type Page } from "@playwright/test";
import { PUBLIC_ROUTES, site } from "./routes";

/*
 * The firm's white logo in the footer (Admin v2 Stage 1; docs/admin-v2-plan.md J1, J2 point 7),
 * on every public route at 375 and 1440:
 * - present, with the firm's name as its alt text, and a link home;
 * - lazy, and not requested while it is still far below the first screen;
 * - its box is reserved: drawn at the logo's own shape before the file arrives, and the
 *   same size after (no shift);
 * - the file the browser downloads at both widths is at most 10 KB (J2 point 7, as agreed).
 *   Sharper screens: see the Stage 1 pull request (a question for the owner).
 */

const FILE = "/images/brand/shafiq-hasan-cpa-logo-white-v2.png";
const SHAPE = 341 / 88;
const MAX_BYTES = 10 * 1024;
/** Beyond this distance below the screen no browser starts a lazy image (Chromium: 1,250–2,500 px). */
const FAR = 3000;

const isLogo = (url: string) => decodeURIComponent(url).includes(FILE);
const logoOf = (page: Page) => page.locator("footer.site-footer a.footer-logo img");

/** Every request for the logo from page load on (sent, not answered: a request in flight counts). */
function watchRequests(page: Page) {
  const urls: string[] = [];
  page.on("request", (req) => {
    if (isLogo(req.url())) urls.push(req.url());
  });
  return urls;
}

for (const route of PUBLIC_ROUTES) {
  test(`${route.path}: the white logo in the footer`, async ({ page }) => {
    const requested = watchRequests(page);
    await page.goto(route.path);
    await page.waitForLoadState("load");

    const link = page.locator("footer.site-footer a.footer-logo");
    const logo = logoOf(page);
    await expect(logo).toHaveCount(1);
    await expect(link).toHaveAttribute("href", "/");
    await expect(logo).toHaveAttribute("alt", site.business.name);
    await expect(logo).toHaveAttribute("loading", "lazy");
    expect(await logo.getAttribute("srcset"), "through the image optimizer").toContain("/_next/image?url=");

    const before = await logo.evaluate((el: HTMLImageElement) => {
      const r = el.getBoundingClientRect();
      return {
        width: r.width,
        height: r.height,
        below: r.top - innerHeight,
        loaded: el.complete && el.naturalWidth > 0,
      };
    });
    // The box has the logo's own shape whether or not the file is there yet.
    expect(before.height).toBe(page.viewportSize()!.width <= 760 ? 40 : 48);
    expect(before.width).toBeCloseTo(before.height * SHAPE, 0);
    if (before.below > FAR) {
      expect(requested, "requested while far below the first screen").toEqual([]);
      expect(before.loaded, "measured before the file arrived").toBe(false);
    }

    await logo.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    // The first request for a size makes the optimizer encode it, which is slow under load.
    await expect
      .poll(() => logo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 1), { timeout: 15_000 })
      .toBe(true);
    const after = await logo.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { width: r.width, height: r.height };
    });
    expect(after.width, "the same width once the file arrived").toBeCloseTo(before.width, 1);
    expect(after.height, "the same height once the file arrived").toBeCloseTo(before.height, 1);
  });
}

test("Home: the logo is not requested until the visitor scrolls near the footer", async ({ page }) => {
  const requested = watchRequests(page);
  await page.goto("/");
  await page.waitForLoadState("load");
  const before = await logoOf(page).evaluate((el: HTMLImageElement) => ({
    below: el.getBoundingClientRect().top - innerHeight,
    loaded: el.complete && el.naturalWidth > 0,
  }));
  expect(before.below, "Home is long enough for this check").toBeGreaterThan(FAR);
  expect(before.loaded).toBe(false);
  expect(requested).toEqual([]);
  await logoOf(page).evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect.poll(() => requested.length).toBeGreaterThan(0);
});

// The agreed check (J2 point 7) is for the test screens, 1x. With the first white logo the file
// on 2x and 3x screens was 5.2 KB in AVIF but 11.1 KB in WebP (browsers without AVIF); the file of
// 2026-12-14 (…-v2, 341×88, 3.4 KB as PNG) is far smaller.
for (const scale of [1]) {
  test(`the file this browser downloads on a ${scale}x screen is at most 10 KB`, async ({ browser, viewport }) => {
    const context = await browser.newContext({ viewport, deviceScaleFactor: scale });
    const page = await context.newPage();
    const files: { url: string; type: string; bytes: number }[] = [];
    page.on("response", async (res) => {
      if (!isLogo(res.url())) return;
      const body = await res.body().catch(() => Buffer.alloc(0));
      files.push({ url: res.url(), type: res.headers()["content-type"] ?? "", bytes: body.length });
    });
    await page.goto("/");
    const logo = logoOf(page);
    await logo.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    // The first request for a size makes the optimizer encode it, which is slow under load.
    await expect
      .poll(() => logo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 1), { timeout: 15_000 })
      .toBe(true);
    const src = await logo.evaluate((el: HTMLImageElement) => el.currentSrc);
    await expect.poll(() => files.find((f) => f.url === src)).toBeTruthy();
    const file = files.find((f) => f.url === src)!;
    expect(file.type, "format").toMatch(/^image\/(avif|webp)$/);
    expect(file.bytes, `${src} (${file.type})`).toBeLessThanOrEqual(MAX_BYTES);
    test.info().annotations.push({
      type: "footer logo",
      description: `${scale}x: ${/[?&]w=(\d+)/.exec(src)?.[1]}w, ${file.type}, ${(file.bytes / 1024).toFixed(1)} KB`,
    });
    await context.close();
  });
}
