import { expect, test, type Page } from "@playwright/test";
import { isPhone, settled } from "./helpers";

/*
 * The image path with photos in place (Phase 7). The firm's photos are not here yet,
 * so the `photos` job of CI writes stand-ins of a real photo's size and weight under
 * the content's file names (scripts/stand-in-photos.mjs), builds, and runs this spec
 * and Lighthouse on these three pages. Without the stand-ins it is skipped: every
 * other spec expects the photos to be missing.
 *
 * What it proves (docs/00-PERFORMANCE.md §3):
 * - every photo goes through the image optimizer with width, height, sizes and a srcset;
 * - the one first-screen photo is preloaded, every other one is lazy;
 * - the file the browser downloads is the smallest one that is sharp enough, in AVIF or WebP;
 * - photos further down are not downloaded before the visitor scrolls to them;
 * - a photo arriving never shifts the layout.
 */

test.skip(!process.env.STAND_IN_PHOTOS, "needs the stand-in photos (scripts/stand-in-photos.mjs; the CI job `photos`)");

const PAGES = [
  {
    url: "/",
    first: "hero-cpa-client-meeting-dallas.jpg",
    photos: ["hero-cpa-client-meeting-dallas.jpg", "shafiq-hasan-client-meeting.jpg", "contact-client-support.jpg"],
  },
  {
    url: "/about",
    first: "shafiq-hasan-cpa.jpg",
    photos: ["shafiq-hasan-cpa.jpg", "accounting-team-working-environment.jpg"],
  },
  { url: "/services/tax", first: "tax-preparation-services.jpg", photos: ["tax-preparation-services.jpg"] },
] as const;

const photoOf = (url: string) =>
  decodeURIComponent(/url=([^&]+)/.exec(url)?.[1] ?? url).match(/photos\/([^/?]+)$/)?.[1] ?? null;

/** Every photo response (optimizer URL → content type and size), from page load on. */
function watchPhotos(page: Page) {
  const seen = new Map<string, { type: string; bytes: number; photo: string }>();
  page.on("response", async (res) => {
    const photo = photoOf(res.url());
    if (!photo || !res.url().includes("/_next/image")) return;
    const body = await res.body().catch(() => Buffer.alloc(0));
    seen.set(res.url(), { type: res.headers()["content-type"] ?? "", bytes: body.length, photo });
  });
  return seen;
}

/** Layout shifts since page load, read from the browser. */
async function startShiftWatch(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __shift: number }).__shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
        if (!entry.hadRecentInput) (window as unknown as { __shift: number }).__shift += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
}

for (const { url, first, photos } of PAGES) {
  test.describe(url, () => {
    test("every photo: optimizer srcset, sizes, width and height; the first-screen one preloaded, the rest lazy", async ({
      page,
    }) => {
      await page.goto(url);
      const imgs = await page.locator("main img").evaluateAll((els) =>
        els.map((img) => {
          const source = img.closest("picture")?.querySelector("source");
          const srcset = source?.getAttribute("srcset") ?? img.getAttribute("srcset") ?? "";
          return {
            srcset,
            sizes: source?.getAttribute("sizes") ?? img.getAttribute("sizes"),
            width: Number(img.getAttribute("width")),
            height: Number(img.getAttribute("height")),
            loading: img.getAttribute("loading"),
            fetchPriority: img.getAttribute("fetchpriority"),
            alt: img.getAttribute("alt"),
          };
        }),
      );
      const shown = imgs.filter((i) => photoOf(i.srcset.split(" ")[0]));
      expect(shown.map((i) => photoOf(i.srcset.split(" ")[0])).sort()).toEqual([...photos].sort());
      for (const img of shown) {
        const photo = photoOf(img.srcset.split(" ")[0]);
        expect(img.width, `${photo} width`).toBeGreaterThan(0);
        expect(img.height, `${photo} height`).toBeGreaterThan(0);
        expect(img.sizes, `${photo} sizes`).toBeTruthy();
        expect(img.alt, `${photo} alt`).toBeTruthy();
        expect(img.srcset.split(",").length, `${photo} srcset candidates`).toBeGreaterThanOrEqual(8);
        expect(img.srcset, photo!).toContain("/_next/image?url=");
        expect(img.loading, `${photo} loading`).toBe(photo === first ? null : "lazy");
        // Without high priority the preloaded photo waits behind the scripts (About: LCP 3.1 s).
        expect(img.fetchPriority, `${photo} fetchpriority`).toBe(photo === first ? "high" : null);
      }

      // One preload for a photo: the first-screen one.
      const preloads = await page.locator('head link[rel="preload"][as="image"]').evaluateAll((els) =>
        els.map((el) => ({
          set: el.getAttribute("imagesrcset") ?? el.getAttribute("href") ?? "",
          priority: el.getAttribute("fetchpriority"),
        })),
      );
      const photoPreloads = preloads.filter((p) => photoOf(p.set.split(" ")[0]));
      expect(photoPreloads.map((p) => photoOf(p.set.split(" ")[0]))).toEqual([first]);
      expect(photoPreloads[0].priority, `${first} preload fetchpriority`).toBe("high");
    });

    test("the browser downloads the smallest sharp-enough file, in AVIF or WebP; nothing shifts", async ({ page }) => {
      test.skip(
        url === "/services/tax" && isPhone(page),
        "phones show no banner photo (tested at the end of this file)",
      );
      await startShiftWatch(page);
      const seen = watchPhotos(page);
      await page.goto(url);
      await page.waitForLoadState("networkidle");

      const visible = page.locator("main img").filter({ visible: true });
      const count = await visible.count();
      const checked: string[] = [];
      for (let i = 0; i < count; i++) {
        const img = visible.nth(i);
        await img.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
        await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 1)).toBe(true);
        const r = await img.evaluate((el: HTMLImageElement) => {
          const candidates = (el.closest("picture")?.querySelector("source")?.srcset ?? el.srcset)
            .split(",")
            .map((c) => Number(c.trim().split(" ")[1]?.replace("w", "")))
            .filter((w) => w > 0)
            .sort((a, b) => a - b);
          return {
            src: el.currentSrc,
            chosen: Number(/[?&]w=(\d+)/.exec(el.currentSrc)?.[1]),
            needed: el.getBoundingClientRect().width * devicePixelRatio,
            candidates,
          };
        });
        const photo = photoOf(r.src);
        if (!photo) continue;
        const smallest = r.candidates.find((w) => w >= r.needed - 1)!;
        const next = r.candidates[r.candidates.indexOf(smallest) + 1] ?? smallest;
        expect(r.chosen, `${photo}: ${Math.round(r.needed)}px needed`).toBeGreaterThanOrEqual(smallest);
        expect(r.chosen, `${photo}: ${Math.round(r.needed)}px needed, not more than one size up`).toBeLessThanOrEqual(
          next,
        );
        const response = seen.get(r.src);
        expect(response?.type, `${photo} format`).toMatch(/^image\/(avif|webp)$/);
        test.info().annotations.push({
          type: "photo",
          description: `${photo}: ${r.chosen}w for ${Math.round(r.needed)}px, ${response?.type}, ${Math.round((response?.bytes ?? 0) / 1024)} KB`,
        });
        checked.push(photo);
      }
      expect(checked.length, "photos checked").toBeGreaterThan(0);

      await settled(page);
      const shift = await page.evaluate(() => (window as unknown as { __shift: number }).__shift);
      expect(shift, "layout shift while the photos load and the page scrolls").toBeLessThanOrEqual(0.05);
    });
  });
}

test("Home: the contact photo far down the page is not downloaded until the visitor scrolls to it", async ({
  page,
}) => {
  test.skip(isPhone(page), "on phones that photo is not shown at all");
  const seen = watchPhotos(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const photosAtLoad = () => [...seen.values()].map((v) => v.photo);
  expect(photosAtLoad()).toContain("hero-cpa-client-meeting-dallas.jpg");
  expect(photosAtLoad()).not.toContain("contact-client-support.jpg");
  await page
    .locator('img[alt="Accountant answering client messages"]')
    .evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect.poll(photosAtLoad).toContain("contact-client-support.jpg");
});

test("service page on a phone: the banner photo is not downloaded at all", async ({ page }) => {
  test.skip(!isPhone(page), "phones only (owner decision, 2026-12-08)");
  const seen = watchPhotos(page);
  await page.goto("/services/tax");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  await page.waitForLoadState("networkidle");
  expect([...seen.values()].map((v) => v.photo)).toEqual([]);
});
