import site from "../../../content/site.json";
import { adminText } from "@/lib/admin/text";

/** A page's name: its menu or footer label, else its address (the Visitors page, the Dashboard). */
const PAGE_NAMES = new Map<string, string>(
  [
    ...site.nav.flatMap((n) => [n, ...(("children" in n ? n.children : undefined) ?? [])]),
    site.nav_button,
    ...site.footer.quick_links,
  ].map((n) => [n.page === "index" ? "/" : `/${n.page}`, n.label]),
);
export const pageName = (path: string) =>
  path === "other" ? adminText.visitors.pages.other : (PAGE_NAMES.get(path) ?? path);
