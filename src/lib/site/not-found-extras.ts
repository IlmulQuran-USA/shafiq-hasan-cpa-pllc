import type { PageExtras } from "@/components/sections/types";
import { ContentError, type GlobalContent } from "@/lib/content/rules";
import type { PageKey } from "@/lib/content/schema";
import { pageHref } from "./routes";

/** The pages the 404 page links to under its button, in this order. */
const WAYS_FORWARD: readonly PageKey[] = ["services", "contact"];

/**
 * More ways forward on the 404 page than Home and Call (owner decision, 2026-12-09):
 * text links to Services and Contact under the banner buttons. Labels and addresses
 * come from site.json `nav`, so no new copy; a page missing from the menu fails the
 * build. No search box here: the header already has one.
 */
export function notFoundExtras(site: GlobalContent): PageExtras {
  return {
    bannerLinks: WAYS_FORWARD.map((page) => {
      const item = site.nav.find((entry) => entry.page === page);
      if (!item) throw new ContentError(`site.json nav must list "${page}" (the 404 page links to it).`);
      return { label: item.label, href: pageHref(item.page) };
    }),
  };
}
