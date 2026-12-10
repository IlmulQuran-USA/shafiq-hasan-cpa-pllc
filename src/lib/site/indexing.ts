import type { MetadataRoute } from "next";
import type { ContentMode } from "@/lib/content/rules";

/*
 * What search engines may index, by content mode (docs/03-CONTENT.md "Two modes",
 * docs/02-SITE-STRUCTURE.md "SEO"). Pure functions of the mode and the content, so
 * the production behaviour is unit-tested even though a production build cannot run
 * until the firm's TODOs are filled (tests/unit/site/indexing.test.ts).
 */

/** The page-level robots value: production indexes every page except one marked `noindex`; preview indexes nothing. */
export function robotsMeta(mode: ContentMode, noindex = false): { index: boolean; follow: boolean } {
  return mode === "production" && !noindex ? { index: true, follow: true } : { index: false, follow: false };
}

/** /robots.txt: production allows all but /admin and names the sitemap; preview disallows everything. */
export function robotsTxt(mode: ContentMode, domain: string): MetadataRoute.Robots {
  if (mode !== "production") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/admin" },
    sitemap: `${domain.replace(/\/+$/, "")}/sitemap.xml`,
  };
}

/** /sitemap.xml: in production, every page not marked `noindex` (the 404 page never); in preview, nothing. */
export function sitemapEntries(
  mode: ContentMode,
  domain: string,
  pages: readonly { href: string; noindex: boolean; notFound?: boolean }[],
): MetadataRoute.Sitemap {
  if (mode !== "production") return [];
  const origin = domain.replace(/\/+$/, "");
  return pages.filter((p) => !p.noindex && !p.notFound).map((p) => ({ url: `${origin}${p.href}` }));
}
