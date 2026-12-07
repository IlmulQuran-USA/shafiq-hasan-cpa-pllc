import { PAGE_KEYS, getPage } from "@/lib/content";
import { pageHref } from "@/lib/site/routes";
import { buildSearchIndex } from "@/lib/site/search";

/**
 * The site search index: title and description of every page that is not noindex.
 * Reads only static content, so it is prerendered at build time and served from the
 * CDN. The search box fetches it the first time it opens.
 */
export function GET() {
  const pages = PAGE_KEYS.filter((key) => key !== "404").map((key) => {
    const page = getPage(key);
    return { href: pageHref(key), title: page.title, description: page.description, noindex: page.noindex };
  });
  return Response.json(buildSearchIndex(pages));
}
