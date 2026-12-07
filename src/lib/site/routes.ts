import type { PageKey } from "@/lib/content/schema";

/** The URL of a content page: `index` is `/`, every other key is `/<key>`. */
export function pageHref(key: PageKey): string {
  return key === "index" ? "/" : `/${key}`;
}

/**
 * Whether a menu link points at the page being shown. `prefix` also matches the
 * pages below it, so "Services" is current on `/services/tax`.
 */
export function isCurrent(pathname: string, href: string, prefix = false): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === href) return true;
  return prefix && href !== "/" && path.startsWith(`${href}/`);
}
