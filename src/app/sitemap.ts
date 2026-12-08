import type { MetadataRoute } from "next";
import { getContentMode, getPage, getSite, PAGE_KEYS } from "@/lib/content";
import { pageHref } from "@/lib/site/routes";

/**
 * /sitemap.xml (docs/03-CONTENT.md "Two modes"): in production, every page that is
 * not `noindex` (Thank You and the 404 page are left out), at the site's domain. In
 * preview the list is empty: an unfinished site is never offered to search engines.
 * Static: built once from the content files, no request data and no dates.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  if (getContentMode() !== "production") return [];
  const domain = getSite().site.domain.replace(/\/+$/, "");
  return PAGE_KEYS.filter((key) => key !== "404" && !getPage(key).noindex).map((key) => ({
    url: `${domain}${pageHref(key)}`,
  }));
}
