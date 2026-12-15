import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { isPhone, open, revealed, scrollThrough, settled, stuckOnFirstScreen } from "./helpers";

/*
 * Phase 3b pages against the production build, in preview mode (the default
 * CONTENT_MODE): About, Services, the five service pages and Industries. Each page's
 * sections in order, its own title and canonical address, the first screen, the
 * scroll reveals, layout at phone and desktop widths, and the static 404 for an
 * unknown service address. Measurements wait for motion to finish (./helpers.ts).
 */

type Json = { title: string; sections: { type: string; review?: string; reviewed?: boolean; hide_if_todo?: boolean }[] };
const read = (file: string) => JSON.parse(readFileSync(path.join(process.cwd(), "content/pages", file), "utf8")) as Json;

const PAGES = [
  { path: "/about", json: read("about.json"), reveal: ['[data-section="profile"] .profile-fact >> nth=2', '[data-section="features"] .feature-item >> nth=3'] },
  { path: "/services", json: read("services.json"), reveal: ['[data-section="cards"] .card-grid > li >> nth=5', '[data-section="steps"] .step >> nth=3'] },
  { path: "/services/tax", json: read("services/tax.json"), reveal: ['[data-section="quotes"] .quote-item >> nth=2', '[data-section="checklist"] .checklist-item >> nth=11', '[data-extra="related"] .related-link >> nth=3'] },
  { path: "/industries", json: read("industries.json"), reveal: ['[data-section="icon_grid"] .industry-tile >> nth=20', '[data-section="icon_grid"] .industry-tile >> nth=40'] },
] as const;

const SERVICE_SLUGS = ["accounting-bookkeeping", "tax", "payroll", "irs-representation", "business-formation-consulting"];

for (const { path: url, json, reveal } of PAGES) {
  test.describe(url, () => {
    test("every section of its JSON, in order, its own title and canonical, one H1, the CTA band", async ({ page }) => {
      await open(page, url);
      await expect(page).toHaveTitle(json.title);
      const types = await page.locator("main [data-section]").evaluateAll((els) => els.map((el) => el.getAttribute("data-section")));
      expect(types).toEqual(json.sections.map((s) => s.type));
      await expect(page.locator("main h1")).toHaveCount(1);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${url}$`));
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /opengraph-image\.png$/);
      await expect(page.getByText(/^Needs review before publishing:/)).toHaveCount(
        json.sections.filter((s) => s.review && !s.reviewed).length,
      );
      await expect(page.getByText("hidden on the live site until the yellow items are filled")).toHaveCount(
        json.sections.filter((s) => s.hide_if_todo).length,
      );
      await expect(page.locator("[data-cta-band] h2")).toBeVisible();
    });

    test("the first screen is there at once: H1, Free Consultation and Call, nothing animating in", async ({ page }) => {
      await open(page, url);
      const banner = page.locator('[data-section="banner"]');
      await expect(banner.locator("h1")).toBeInViewport();
      expect(await banner.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
      expect(await banner.locator("h1").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
      await expect(banner.getByRole("link", { name: "Free Consultation" })).toBeInViewport();
      await expect(banner.getByRole("link", { name: /Call 214-256-4111/ })).toHaveAttribute("href", "tel:+12142564111");
      await expect(banner.getByRole("link", { name: /Call 214-256-4111/ })).toBeInViewport();
      // Whatever peeks in under the banner is fully there too, not stuck mid-fade.
      expect(await stuckOnFirstScreen(page)).toEqual([]);
    });

    test("sections fade in as they are scrolled to, and end fully visible", async ({ page }) => {
      await open(page, url);
      for (const selector of reveal) {
        const el = page.locator(selector);
        await revealed(el);
        expect(await el.evaluate((node) => getComputedStyle(node).opacity), selector).toBe("1");
        await expect(el, selector).toBeInViewport();
      }
    });

    test("no horizontal overflow; tap targets are large enough; no errors while scrolling", async ({ page }) => {
      const errors = await open(page, url);
      await scrollThrough(page);
      await settled(page);
      const result = await page.evaluate((phone) => {
        const vw = document.documentElement.clientWidth;
        const min = phone ? 44 : 24;
        const small = [...document.querySelectorAll("main a, main button, main summary")]
          .map((el) => {
            const target = el.closest(".card:has(.card-link)") ?? el;
            const r = target.getBoundingClientRect();
            return { el: `${el.tagName} ${(el.textContent ?? "").trim().slice(0, 30)}`, w: r.width, h: r.height };
          })
          .filter((t) => t.w < min || t.h < min);
        return { scrollWidth: document.documentElement.scrollWidth, vw, small };
      }, isPhone(page));
      expect(result.scrollWidth).toBeLessThanOrEqual(result.vw);
      expect(result.small).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test.describe("service pages", () => {
  test("all five are static pages with their own title and canonical address", async ({ page }) => {
    for (const slug of SERVICE_SLUGS) {
      const json = read(`services/${slug}.json`);
      const response = await page.goto(`/services/${slug}`);
      expect(response?.status(), slug).toBe(200);
      await expect(page).toHaveTitle(json.title);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/services/${slug}$`));
    }
  });

  test("F25: the Services overview banner shows the credentials as text, like the service pages", async ({ page }) => {
    await open(page, "/services");
    const banner = page.locator('[data-section="banner"]');
    await expect(banner.locator(".banner-credentials").getByText("Member of AICPA")).toBeVisible();
  });

  test("an unknown service address is the 404 page", async ({ page }) => {
    const response = await page.goto("/services/not-a-service");
    expect(response?.status()).toBe(404);
  });

  test("breadcrumbs, BreadcrumbList JSON-LD, credentials, and Other services before the FAQ", async ({ page }) => {
    await open(page, "/services/tax");
    const trail = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(trail.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    await expect(trail.getByRole("link", { name: "Services" })).toHaveAttribute("href", "/services");
    await expect(trail.locator('[aria-current="page"]')).toHaveText("Tax Services");

    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    const crumbs = ld.map((t) => JSON.parse(t)).find((d) => d["@type"] === "BreadcrumbList");
    expect(crumbs.itemListElement.map((i: { name: string }) => i.name)).toEqual(["Home", "Services", "Tax Services"]);

    await expect(page.locator('[data-section="banner"]').getByText("Member of AICPA")).toBeVisible();

    const order = await page.locator("main section").evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-section") ?? el.getAttribute("data-extra")).filter(Boolean),
    );
    expect(order.indexOf("related")).toBe(order.indexOf("faq") - 1);
    const related = page.locator('[data-extra="related"]');
    await expect(related.getByRole("link")).toHaveCount(4);
    await expect(related.getByRole("link", { name: "Tax Services" })).toHaveCount(0);

    await related.getByRole("link", { name: "Payroll Services" }).click();
    await expect(page).toHaveURL(/\/services\/payroll$/);
    await settled(page); // the page cross-fade holds the old and the new page for a moment
    // The Tax page stays in the document, hidden (Next.js <Activity>); one H1 is shown.
    await expect(page.locator("main h1:visible")).toHaveText("Payroll Services in Richardson, TX");
    const ids = await page.locator("[id]").evaluateAll((els) => els.map((el) => el.id));
    expect(ids.length).toBe(new Set(ids).size);
  });

  test("banner photo: none on phones (no image downloaded), shown beside the text on desktops", async ({ page }) => {
    const images: string[] = [];
    page.on("request", (r) => r.resourceType() === "image" && images.push(r.url()));
    await open(page, "/services/tax");
    const media = page.locator('[data-section="banner"] .banner-media');
    if (isPhone(page)) {
      await expect(media).toBeHidden();
      // The logo is an image too; no banner photo may be fetched.
      expect(images.map((u) => decodeURIComponent(u)).filter((u) => u.includes("/images/photos/"))).toEqual([]);
    } else {
      await expect(media).toBeVisible();
      const [copy, box] = await Promise.all([
        page.locator('[data-section="banner"] .banner-copy').boundingBox(),
        media.boundingBox(),
      ]);
      if ((page.viewportSize()?.width ?? 0) > 1080) expect(box!.x).toBeGreaterThan(copy!.x + copy!.width - 1);
    }
  });
});

test("Quotes are worries, not reviews: no names and no stars", async ({ page }) => {
  await open(page, "/services/tax");
  const quotes = page.locator('[data-section="quotes"]');
  await expect(quotes.locator("q")).toHaveCount(3);
  await expect(quotes.locator("figcaption, cite")).toHaveCount(0);
});

test("About without the photo of Shafiq Hasan (Q7): no photo slot, no stand-in; no team (Q8)", async ({ page }) => {
  await open(page, "/about");
  const profile = page.locator('[data-section="profile"]');
  await revealed(profile.locator(".profile-facts"));
  await expect(profile.locator(".profile-media, .section-media, img")).toHaveCount(0);
  await expect(profile.getByText(/Photo missing/)).toHaveCount(0);
  // One column: the copy starts at the content's left edge, no empty box beside it.
  const grid = (await profile.locator(".profile-grid").boundingBox())!;
  const copy = (await profile.locator(".profile-copy").boundingBox())!;
  expect(Math.abs(copy.x - grid.x)).toBeLessThan(1);
  await expect(page.locator('[data-section="team"]')).toHaveCount(0);
});

test.describe("Google reviews link (D30)", () => {
  const google = "https://search.google.com/local/reviews?placeid=ChIJQXpVfnEfTIYRSLom3kt3QoI";
  const facebook = "https://facebook.com/shafiqhasancpa";

  test("in the footer right after Facebook, a new tab with no opener and no referrer, and the screen-reader note", async ({ page }) => {
    await open(page, "/");
    const links = page.locator("footer a[href^='https://facebook.com'], footer a[href^='https://search.google.com']");
    expect(await links.evaluateAll((els) => els.map((el) => el.getAttribute("href")))).toEqual([facebook, google]);
    const link = page.locator(`footer a[href="${google}"]`);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(link).toHaveAccessibleName("Google reviews (opens in a new tab)");
    // The same settings as the Facebook link beside it.
    const fb = page.locator(`footer a[href="${facebook}"]`);
    for (const attr of ["target", "rel", "class"]) expect(await link.getAttribute(attr), attr).toBe(await fb.getAttribute(attr));
  });

  test("in the top bar on desktops, after Facebook, and the bar stays on one line at 1081px", async ({ page }) => {
    test.skip(isPhone(page), "the top bar is for desktops only");
    await page.setViewportSize({ width: 1081, height: 900 });
    await open(page, "/");
    const bar = page.locator(".top-bar");
    await expect(bar.locator(`a[href="${google}"]`)).toBeVisible();
    const order = await bar.locator("a[target=_blank]").evaluateAll((els) => els.map((el) => el.getAttribute("href")));
    expect(order.slice(0, 2)).toEqual([facebook, google]);
    // One line: every link in the bar sits inside the bar's height, on the same row.
    const box = (await bar.boundingBox())!;
    const tops = await bar.locator("a").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
    const bottoms = await bar.locator("a").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().bottom));
    expect(Math.max(...bottoms)).toBeLessThanOrEqual(box.y + box.height + 0.5);
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1081);
  });
});
