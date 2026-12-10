import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { DEV_ROUTES, DOMAIN, PUBLIC_ROUTES, site, stripTodo } from "./routes";

/*
 * SEO of every public route (docs/02-SITE-STRUCTURE.md "SEO"), against the preview
 * build: its own title and description from its JSON, one H1 and headings in order,
 * the canonical address, Open Graph and Twitter tags, the language, noindex
 * everywhere in preview, nothing in the sitemap, and a real 404 status. The
 * production side of robots and the sitemap is in tests/unit/site/indexing.test.ts.
 *
 * Structured data: only what the visitor can see (Google: "Don't mark up content
 * that is not visible to readers of the page"), and never a TODO.
 *
 * The tags are the same in every browser, so they are checked once (chromium-1440).
 * What a visitor can see depends on the width, so that test runs in every project.
 */

const meta = (page: Page, attr: "name" | "property", key: string) =>
  page.locator(`meta[${attr}="${key}"]`).getAttribute("content");

test.describe("tags and headings", () => {
  test.beforeEach(() => {
    test.skip(test.info().project.name !== "chromium-1440", "server-rendered tags: one browser is enough");
  });

  for (const route of PUBLIC_ROUTES) {
    test(`${route.path}: status, title, description, canonical, Open Graph, Twitter, lang, robots, headings`, async ({ page }) => {
      const response = await page.goto(route.path);
      expect(response?.status()).toBe(route.status);

      const title = stripTodo(route.json.title);
      const description = stripTodo(route.json.description);
      expect(title.length).toBeGreaterThan(0);
      expect(description.length).toBeGreaterThan(0);
      await expect(page).toHaveTitle(title);
      expect(await meta(page, "name", "description")).toBe(description);
      expect(await page.locator("html").getAttribute("lang")).toBe(site.site.language);

      // Preview build: noindex, nofollow everywhere. Next.js adds a second tag of its own,
      // plain "noindex", to a 404 page.
      const robots = await page.locator('meta[name="robots"]').evaluateAll((els) => els.map((el) => el.getAttribute("content")));
      expect(robots).toContain("noindex, nofollow");
      expect(robots.filter((value) => value !== "noindex, nofollow")).toEqual(route.status === 404 ? ["noindex"] : []);

      const headings = await page.locator("h1, h2, h3, h4, h5, h6").evaluateAll((els) => els.map((el) => Number(el.tagName[1])));
      expect(headings.filter((level) => level === 1), "exactly one H1").toHaveLength(1);
      expect(headings[0], "the first heading is the H1").toBe(1);
      const skips = headings.flatMap((level, i) => (i > 0 && level > headings[i - 1] + 1 ? [`h${headings[i - 1]} → h${level}`] : []));
      expect(skips, "no heading level skipped").toEqual([]);

      if (route.status === 404) {
        // The 404 page has no address of its own: no canonical, no og:url.
        await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
        return;
      }

      const url = `${DOMAIN}${route.path === "/" ? "/" : route.path}`;
      const canonical = page.locator('link[rel="canonical"]');
      await expect(canonical).toHaveCount(1);
      expect((await canonical.getAttribute("href"))?.replace(/\/$/, "")).toBe(url.replace(/\/$/, ""));

      expect(await meta(page, "property", "og:title")).toBe(title);
      expect(await meta(page, "property", "og:description")).toBe(description);
      expect((await meta(page, "property", "og:url"))?.replace(/\/$/, "")).toBe(url.replace(/\/$/, ""));
      expect(await meta(page, "property", "og:type")).toBe("website");
      expect(await meta(page, "property", "og:site_name")).toBe(site.business.name);
      expect(await meta(page, "property", "og:locale")).toBe("en_US");
      expect(await meta(page, "property", "og:image")).toBe(`${DOMAIN}/opengraph-image.png`);
      expect(await meta(page, "property", "og:image:width")).toBe("1200");
      expect(await meta(page, "property", "og:image:height")).toBe("630");

      expect(await meta(page, "name", "twitter:card")).toBe("summary_large_image");
      expect(await meta(page, "name", "twitter:title")).toBe(title);
      expect(await meta(page, "name", "twitter:description")).toBe(description);
      expect(await meta(page, "name", "twitter:image")).toBe(`${DOMAIN}/opengraph-image.png`);
    });
  }

  test("every title and every description is the page's own: no two pages share one", () => {
    const titles = PUBLIC_ROUTES.map((r) => stripTodo(r.json.title));
    const descriptions = PUBLIC_ROUTES.map((r) => stripTodo(r.json.description));
    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });

  test("the share image is there: a 1200×630 PNG", async ({ request }) => {
    const res = await request.get("/opengraph-image.png");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
    const png = await res.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  test("the developer pages are never indexed", async ({ page }) => {
    for (const url of DEV_ROUTES) {
      await page.goto(url);
      const robots = await page.locator('meta[name="robots"]').evaluateAll((els) => els.map((el) => el.getAttribute("content")));
      expect(robots, url).toEqual(["noindex, nofollow"]);
    }
  });

  test("robots.txt disallows everything and names no sitemap; the sitemap is empty (preview)", async ({ request }) => {
    const text = await (await request.get("/robots.txt")).text();
    expect(text).toMatch(/^User-Agent: \*\s*\nDisallow: \/\s*$/im);
    expect(text).not.toMatch(/Sitemap:/i);
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(sitemap.headers()["content-type"]).toContain("xml");
    expect(await sitemap.text()).not.toContain("<url>");
  });

  test("unknown addresses answer with a real 404 status, never a 200", async ({ request }) => {
    for (const url of ["/no-such-page", "/services/not-a-service", "/about/team", "/contact.html", "/index.html", "/thank-you/x"]) {
      expect((await request.get(url, { maxRedirects: 0 })).status(), url).toBe(404);
    }
  });

  test("Lighthouse CI measures every public route (lighthouserc.json)", () => {
    const rc = JSON.parse(readFileSync(path.join(process.cwd(), "lighthouserc.json"), "utf8"));
    const measured = (rc.ci.collect.url as string[]).map((u) => new URL(u).pathname);
    for (const url of [...PUBLIC_ROUTES.map((r) => r.path), ...DEV_ROUTES]) expect(measured, url).toContain(url);
  });
});

type LdNode = Record<string, unknown>;

async function jsonLd(page: Page): Promise<LdNode[]> {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  return blocks.map((text) => JSON.parse(text) as LdNode);
}

/** "Mon–Fri 9:00 AM–5:00 PM" → the same hours as schema.org gives them, to compare with the markup. */
function shownHours(text: string) {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const m = /^(\w{3})–(\w{3}) (\d{1,2}):(\d{2}) (AM|PM)–(\d{1,2}):(\d{2}) (AM|PM)$/.exec(text);
  if (!m) throw new Error(`hours not in the expected form: ${text}`);
  const clock = (h: string, min: string, half: string) =>
    `${String((Number(h) % 12) + (half === "PM" ? 12 : 0)).padStart(2, "0")}:${min}`;
  return {
    dayOfWeek: names.slice(days.indexOf(m[1]), days.indexOf(m[2]) + 1),
    opens: clock(m[3], m[4], m[5]),
    closes: clock(m[6], m[7], m[8]),
  };
}

test.describe("structured data shows only what the visitor sees", () => {
  for (const route of PUBLIC_ROUTES) {
    test(`${route.path}: one AccountingService, every value on the page, no TODO`, async ({ page }) => {
      await page.goto(route.path);
      const blocks = await jsonLd(page);
      for (const block of blocks) expect(JSON.stringify(block)).not.toMatch(/TODO|\{\{|\}\}|"NONE"/);

      const business = blocks.filter((b) => b["@type"] === "AccountingService");
      expect(business).toHaveLength(1);
      const ld = business[0] as LdNode & {
        address: Record<string, string>;
        openingHoursSpecification?: { dayOfWeek: string[]; opens: string; closes: string }[];
        areaServed?: { name: string }[];
        founder?: { name: string; jobTitle: string; honorificSuffix?: string };
        sameAs?: string[];
      };

      // What a reader sees: the rendered text (hidden elements excluded) and the links.
      const text = await page.locator("body").innerText();
      const visibleHrefs = await page
        .locator("a[href]")
        .evaluateAll((els) => els.filter((el) => (el as HTMLElement).offsetParent !== null).map((el) => el.getAttribute("href")));
      const seen = (value: string) => expect(text, value).toContain(value);

      expect(ld.url).toBe(site.site.domain);
      seen(ld.name as string);
      expect(visibleHrefs, "telephone").toContain(`tel:${ld.telephone}`);
      seen(ld.faxNumber as string);
      seen(ld.email as string);
      for (const key of ["streetAddress", "addressLocality", "addressRegion", "postalCode"]) seen(ld.address[key]);
      expect(ld.address.addressCountry).toBe("US");

      // The hours in the markup are the hours on the page.
      seen(site.business.hours);
      expect(ld.openingHoursSpecification).toEqual([{ "@type": "OpeningHoursSpecification", ...shownHours(site.business.hours) }]);

      for (const url of ld.sameAs ?? []) expect(visibleHrefs, url).toContain(url);
      for (const state of ld.areaServed ?? []) seen(state.name);
      if (ld.founder) {
        seen(`${ld.founder.name}${ld.founder.honorificSuffix ? `, ${ld.founder.honorificSuffix}` : ""}`);
        seen(ld.founder.jobTitle);
      }

      // The pages that show the states and the owner carry them (src/lib/site/json-ld.ts, PAGE_FACTS).
      expect(!!ld.areaServed, "areaServed").toBe(["index", "contact"].includes(route.key));
      expect(!!ld.founder, "founder").toBe(["index", "about"].includes(route.key));

      // Service pages: the breadcrumb trail in the markup is the one on the page.
      const crumbs = blocks.find((b) => b["@type"] === "BreadcrumbList") as { itemListElement: { name: string; item: string }[] } | undefined;
      expect(!!crumbs, "BreadcrumbList").toBe(route.key.startsWith("services/"));
      if (crumbs) {
        const trail = page.locator("nav.breadcrumbs ol li");
        await expect(trail).toHaveCount(crumbs.itemListElement.length);
        for (const [i, item] of crumbs.itemListElement.entries()) {
          await expect(trail.nth(i)).toContainText(item.name);
          expect(item.item.startsWith(DOMAIN)).toBe(true);
        }
      }
    });
  }
});
