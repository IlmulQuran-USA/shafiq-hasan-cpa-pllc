/**
 * TEMPORARY — Phase 3 removes this file.
 *
 * Pages the menu, footer and search already link to but that are not built yet
 * (Phase 3). Prefetching them returns 404, which the browser logs as console errors
 * (and Lighthouse counts). NavLink turns prefetch off for these paths only. When
 * Phase 3 adds the pages, delete this file and its use in nav-link.tsx.
 */
export const PENDING_PAGES: ReadonlySet<string> = new Set([
  "/about",
  "/services",
  "/services/accounting-bookkeeping",
  "/services/tax",
  "/services/payroll",
  "/services/irs-representation",
  "/services/business-formation-consulting",
  "/industries",
  "/contact",
  "/free-consultation",
  "/career",
  "/privacy",
  "/disclaimer",
  "/thank-you",
]);

/** Props for a next/link: no prefetch for a page that does not exist yet. */
export function prefetchFor(href: string): { prefetch?: false } {
  return PENDING_PAGES.has(href) ? { prefetch: false } : {};
}
