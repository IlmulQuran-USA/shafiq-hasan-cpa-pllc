import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getPage, getSite, PAGE_KEYS } from "@/lib/content";
import { prepareGlobal } from "@/lib/content/rules";
import { robotsMeta, robotsTxt, sitemapEntries } from "@/lib/site/indexing";
import { accountingServiceJsonLd, PAGE_FACTS, serializeJsonLd } from "@/lib/site/json-ld";
import { pageMetadata, rootMetadata } from "@/lib/site/metadata";
import { pageHref } from "@/lib/site/routes";
import { makeCtx, makeSite } from "../content/fixtures";

/*
 * Search-engine behaviour in both modes (docs/03-CONTENT.md "Two modes"). The e2e
 * tests run the preview build; a production build cannot run until the firm's TODOs
 * are filled, so the production side is proven here on the same functions the
 * routes call (src/app/robots.ts, sitemap.ts, layout.tsx and every page).
 */

const DOMAIN = "https://www.shafiqhasancpa.com";
const pages = PAGE_KEYS.map((key) => ({
  key,
  href: pageHref(key),
  noindex: getPage(key).noindex,
  notFound: key === "404",
}));

describe("robots meta", () => {
  it("production indexes and follows; preview never", () => {
    expect(robotsMeta("production")).toEqual({ index: true, follow: true });
    expect(robotsMeta("preview")).toEqual({ index: false, follow: false });
  });

  it("a page marked noindex is never indexed, in either mode", () => {
    expect(robotsMeta("production", true)).toEqual({ index: false, follow: false });
    expect(robotsMeta("preview", true)).toEqual({ index: false, follow: false });
  });

  it("the root layout carries the mode's value", () => {
    const site = getSite();
    expect(rootMetadata(site, getPage("index"), "production").robots).toEqual({ index: true, follow: true });
    expect(rootMetadata(site, getPage("index"), "preview").robots).toEqual({ index: false, follow: false });
  });

  it("Thank You overrides it with noindex; no other page sets robots, so they inherit the mode's value", () => {
    const site = getSite();
    for (const { key, href } of pages) {
      if (key === "404") continue; // not-found.tsx sets noindex itself (tests/e2e/seo.spec.ts)
      const meta = pageMetadata(getPage(key), href, site);
      if (key === "thank-you") expect(meta.robots, key).toEqual({ index: false, follow: false });
      else expect(meta, key).not.toHaveProperty("robots");
    }
  });
});

describe("robots.txt", () => {
  it("production: everything but /admin, and the sitemap's address", () => {
    expect(robotsTxt("production", `${DOMAIN}/`)).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: "/admin" },
      sitemap: `${DOMAIN}/sitemap.xml`,
    });
  });

  it("preview: nothing at all, and no sitemap", () => {
    expect(robotsTxt("preview", DOMAIN)).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });
});

describe("sitemap.xml", () => {
  it("production: every indexable page at the domain, without Thank You or the 404 page", () => {
    const urls = sitemapEntries("production", `${DOMAIN}/`, pages).map((e) => e.url);
    expect(urls).toContain(`${DOMAIN}/`);
    expect(urls).toContain(`${DOMAIN}/services/tax`);
    expect(urls).not.toContain(`${DOMAIN}/thank-you`);
    expect(urls).not.toContain(`${DOMAIN}/404`);
    expect(urls).toHaveLength(pages.filter((p) => !p.noindex && !p.notFound).length);
    expect(urls).toHaveLength(14);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("preview: empty", () => {
    expect(sitemapEntries("preview", DOMAIN, pages)).toEqual([]);
  });
});

describe("page metadata", () => {
  it("own title and description, canonical path, Open Graph and Twitter card with the share image", () => {
    const site = getSite();
    const page = getPage("about");
    const meta = pageMetadata(page, "/about", site);
    expect(meta).toMatchObject({
      title: page.title,
      description: page.description,
      alternates: { canonical: "/about" },
      openGraph: { url: "/about", title: page.title, description: page.description, siteName: site.business.name },
      twitter: { card: "summary_large_image", title: page.title, description: page.description },
    });
  });
});

describe("JSON-LD: never a TODO, a marker or NONE", () => {
  it("on every page, from the real content", () => {
    const site = getSite();
    for (const key of PAGE_KEYS) {
      const text = serializeJsonLd(accountingServiceJsonLd(site, PAGE_FACTS[key]));
      expect(text, key).not.toMatch(/TODO|\{\{|\}\}|"NONE"/);
    }
  });

  it("a TODO in a social link stays out of sameAs", () => {
    const raw = makeSite((s) => (s.links.facebook = "{{TODO: Facebook page}}"));
    const global = prepareGlobal(raw, makeCtx("preview", raw)).value;
    expect(serializeJsonLd(accountingServiceJsonLd(global, ["areaServed", "founder"]))).not.toMatch(/TODO|\{\{/);
  });
});
