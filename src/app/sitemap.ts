import type { MetadataRoute } from "next";
import { getContentMode, getPage, getSite, PAGE_KEYS } from "@/lib/content";
import { sitemapEntries } from "@/lib/site/indexing";
import { pageHref } from "@/lib/site/routes";

/**
 * /sitemap.xml (docs/03-CONTENT.md "Two modes"): in production, every page that is
 * not `noindex` (Thank You and the 404 page are left out), at the site's domain. In
 * preview the list is empty: an unfinished site is never offered to search engines.
 * Static: built once from the content files, no request data and no dates.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const mode = getContentMode();
  if (mode !== "production") return [];
  const pages = PAGE_KEYS.map((key) => ({
    href: pageHref(key),
    noindex: !!getPage(key).noindex,
    notFound: key === "404",
  }));
  return sitemapEntries(mode, getSite().site.domain, pages);
}
