import { expect, test, type Page } from "@playwright/test";
import { PUBLIC_ROUTES, site } from "./routes";

/*
 * The firm's white logo in the footer (Admin v2 Stage 1; docs/admin-v2-plan.md J1, J2 point 7),
 * on every public route at 375 and 1440:
 * - present, with the firm's name as its alt text, and a link home;
 * - lazy, and not downloaded while it is still far below the first screen;
 * - its box is reserved: the same size before and after the file arrives (no shift);
 * - the file the browser downloads is AVIF or WebP and at most 10 KB.
 */

const FILE = "/images/brand/shafiq-hasan-cpa-logo-white.png";
const MAX_BYTES = 10 * 1024;
/** Beyond this distance below the screen no browser starts a lazy image (Chromium: 1,250–2,500 px). */
const FAR = 3000;

const isLogo = (url: string) => decodeURIComponent(url).includes(FILE);

function watchLogo(page: Page) {
  const seen: { url: string; type: string; bytes: number }[] = [];
  page.on("response", async (res) => {
    if (!isLogo(res.url())) return;
    const body = await res.body().catch(() => Buffer.alloc(0));
    seen.push({ url: res.url(), type: res.headers()["content-type"] ?? "", bytes: body.length });
  });
  return seen;
}

for (const route of PUBLIC_ROUTES) {
  test(`${route.path}: the white logo in the footer`, async ({ page }) => {
    const seen = watchLogo(page);
    await page.goto(route.path);
    await page.waitForLoadState("load");

    const link = page.locator("footer.site-footer a.footer-logo");
    const logo = link.locator("img");
    await expect(logo).toHaveCount(1);
    await expect(link).toHaveAttribute("href", "/");
    await expect(logo).toHaveAttribute("alt", site.business.name);
    await expect(logo).toHaveAttribute("loading", "lazy");
    expect(await logo.getAttribute("srcset"), "through the image optimizer").toContain("/_next/image?url=");

    const before = await logo.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { width: r.width, height: r.height, below: r.top - innerHeight };
    });
    if (before.below > FAR) expect(seen, "downloaded before the visitor scrolled near it").toEqual([]);

    await logo.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect.poll(() => logo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 1)).toBe(true);
    const after = await logo.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { width: r.width, height: r.height, src: (el as HTMLImageElement).currentSrc };
    });
    expect(after.width, "width reserved before the file arrived").toBeCloseTo(before.width, 1);
    expect(after.height, "height reserved before the file arrived").toBeCloseTo(before.height, 1);
    expect(after.height).toBe(page.viewportSize()!.width <= 760 ? 32 : 40);

    await expect.poll(() => seen.find((s) => s.url === after.src)).toBeTruthy();
    const file = seen.find((s) => s.url === after.src)!;
    expect(file.type, "format").toMatch(/^image\/(avif|webp)$/);
    expect(file.bytes, "file size").toBeLessThanOrEqual(MAX_BYTES);
    test.info().annotations.push({
      type: "footer logo",
      description: `${route.path}: ${/[?&]w=(\d+)/.exec(after.src)?.[1]}w, ${file.type}, ${(file.bytes / 1024).toFixed(1)} KB`,
    });
  });
}
