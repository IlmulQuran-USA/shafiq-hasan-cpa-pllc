import { expect, test, type Page } from "@playwright/test";
import { isPhone, settled } from "./helpers";

/*
 * The image path with every photo in place (Phase 7). The generated pictures are
 * committed (2026-12-13); Shafiq Hasan's photo (REAL-01) is not here yet, so the
 * `photos` job of CI writes a stand-in of a real photo's size and weight for that slot
 * only (scripts/stand-in-photos.mjs), builds, and runs this spec and Lighthouse on
 * these three pages. Without the stand-in it is skipped: every other spec expects
 * About without the photo.
 *
 * What it proves (docs/00-PERFORMANCE.md §3):
 * - every photo goes through the image optimizer with width, height, sizes and a srcset;
 * - the one first-screen photo is preloaded, every other one is lazy;
 * - the file the browser downloads is the smallest one that is sharp enough, in AVIF or WebP;
 * - photos further down are not downloaded before the visitor scrolls to them;
 * - a photo arriving never shifts the layout.
 */

test.skip(!process.env.STAND_IN_PHOTOS, "needs the stand-in photos (scripts/stand-in-photos.mjs; the CI job `photos`)");

/**
 * `first`: the one photo preloaded. `firstLoading`: its <img> loading attribute.
 * `preloadMedia`: the screens its preload is for (null: all). About's photo is preloaded
 * on tablets and desktops only and lazy on phones, where it is the 104px square beside the
 * heading (measured, src/components/sections/profile.tsx). The service banner is not
 * shown on phones at all.
 */
const PAGES = [
  {
    url: "/",
    first: "hero-cpa-client-meeting-dallas.webp",
    firstLoading: null,
    preloadMedia: null,
    photos: [
      "hero-cpa-client-meeting-dallas.webp",
      "client-meeting-financial-plan.webp",
      "contact-client-support.webp",
    ],
  },
  {
    url: "/about",
    first: "shafiq-hasan-cpa.jpg",
    firstLoading: "lazy",
    preloadMedia: "(min-width: 761px)",
    photos: ["shafiq-hasan-cpa.jpg", "accounting-desk-documents.webp"],
  },
  {
    url: "/services/tax",
    first: "tax-preparation-services.webp",
    firstLoading: null,
    preloadMedia: "(min-width: 761px)",
    photos: ["tax-preparation-services.webp"],
  },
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

for (const { url, first, firstLoading, preloadMedia, photos } of PAGES) {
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
        expect(img.loading, `${photo} loading`).toBe(photo === first ? firstLoading : "lazy");
      }

      // One preload for a photo: the first-screen one, for the screens it is meant for. In <head>
      // (next/image) or just before the photo (About, banners: a <link> that stays on its page).
      const preloads = await page.locator('link[rel="preload"][as="image"]').evaluateAll((els) =>
        els.map((el) => ({
          set: el.getAttribute("imagesrcset") ?? el.getAttribute("href") ?? "",
          media: el.getAttribute("media"),
        })),
      );
      const photoPreloads = preloads.filter((p) => photoOf(p.set.split(" ")[0]));
      expect(photoPreloads.map((p) => photoOf(p.set.split(" ")[0]))).toEqual([first]);
      expect(photoPreloads[0].media, `${first} preload media`).toBe(preloadMedia);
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
          // The width the file is drawn at: with object-fit: cover a box taller than the
          // file's shape (pictures beside text from 1081px, DESIGN.md §7) draws it wider than
          // the box, cut at the sides.
          const box = el.getBoundingClientRect();
          const fit = getComputedStyle(el).objectFit;
          const drawn = fit === "cover" ? Math.max(box.width, (box.height * el.naturalWidth) / el.naturalHeight) : box.width;
          return {
            src: el.currentSrc,
            chosen: Number(/[?&]w=(\d+)/.exec(el.currentSrc)?.[1]),
            needed: drawn * devicePixelRatio,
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
  expect(photosAtLoad()).toContain("hero-cpa-client-meeting-dallas.webp");
  expect(photosAtLoad()).not.toContain("contact-client-support.webp");
  await page
    .locator('img[alt="An accountant typing on a laptop at a desk"]')
    .evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect.poll(photosAtLoad).toContain("contact-client-support.webp");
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

test("About on a phone: a 104px square photo beside the heading, and text is the largest paint", async ({ page }) => {
  test.skip(!isPhone(page), "phones only (owner decision, 2026-12-10)");
  await page.goto("/about");
  await page.waitForLoadState("networkidle");
  const photo = page.locator(".profile-media img");
  const heading = page.locator(".profile-grid h2");
  await expect.poll(() => photo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 1)).toBe(true);
  const p = (await photo.boundingBox())!;
  const h = (await heading.boundingBox())!;
  expect(Math.round(p.width)).toBe(104);
  expect(Math.round(p.height)).toBe(104);
  expect(h.x, "the heading is right of the photo").toBeGreaterThanOrEqual(p.x + p.width);
  expect(h.y < p.y + p.height && p.y < h.y + h.height, "the heading sits beside the photo").toBe(true);
  expect(p.y + p.height, "the photo is on the first screen").toBeLessThanOrEqual(page.viewportSize()!.height);
  // The largest paint is text, not the photo: the reason for the small photo (LCP budget).
  // WebKit does not report largest-contentful-paint; Chromium does (Lighthouse uses Chromium).
  const lcp = await page.evaluate(() =>
    PerformanceObserver.supportedEntryTypes.includes("largest-contentful-paint")
      ? new Promise<string>((resolve) =>
          new PerformanceObserver((list) => {
            const last = list.getEntries().at(-1) as (PerformanceEntry & { element?: Element }) | undefined;
            resolve(last?.element?.tagName ?? "");
          }).observe({ type: "largest-contentful-paint", buffered: true }),
        )
      : null,
  );
  if (lcp !== null) expect(lcp, "largest paint").not.toBe("IMG");
});

/** Time of the page's latest request (photos and route prefetches start while it scrolls). */
function lastRequest(page: Page) {
  const state = { at: Date.now() };
  page.on("request", () => (state.at = Date.now()));
  return state;
}

/**
 * Waits until no request has started for 1 s, at most 15 s. Not "networkidle", which does not
 * settle after scrolling, and not a count of requests in flight: in CI one never reports done.
 */
async function quiet(page: Page, last: { at: number }) {
  const until = Date.now() + 15_000;
  while (Date.now() - last.at < 1_000 && Date.now() < until) await page.waitForTimeout(100);
  await page.waitForTimeout(500); // let the responses of the last requests arrive
}

test("a page downloads only its own photos, never those of the pages its links prefetch", async ({ page }) => {
  test.skip(isPhone(page), "the header links and the service cards are prefetched on wide screens");
  test.setTimeout(120_000);
  // A Server Component's react-dom preload() travels in the prefetch data: Home, Contact and
  // Services downloaded the About photo and the service banners (Phase 7). The preloads are
  // now <link> elements, rendered on their own page only.
  const own: Record<string, string[]> = {
    "/": ["hero-cpa-client-meeting-dallas.webp", "client-meeting-financial-plan.webp", "contact-client-support.webp"],
    "/contact": [],
    "/services": [],
  };
  for (const [url, photos] of Object.entries(own)) {
    const seen = watchPhotos(page);
    const last = lastRequest(page);
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    for (let y = 0; y < 8; y++) {
      await page.mouse.wheel(0, 700);
      await page.waitForTimeout(150);
    }
    await quiet(page, last);
    const foreign = [...new Set([...seen.values()].map((v) => v.photo))].filter((p) => !photos.includes(p));
    expect(foreign, `${url} downloaded another page's photo`).toEqual([]);
    page.removeAllListeners("response");
    page.removeAllListeners("request");
  }
});
