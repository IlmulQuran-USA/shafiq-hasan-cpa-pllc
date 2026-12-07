/**
 * Layout of every public page.
 *
 * `ensureStatic = "navigation"` makes `next build` (and `next dev`) fail if any
 * public page reads request data or uncached data, so every public page stays
 * static and served from the CDN. Never remove this line or weaken its value
 * (`docs/00-PERFORMANCE.md` §1).
 *
 * Top bar, header, CTA band, footer and mobile bar arrive in Phase 2.
 */
export const ensureStatic = "navigation";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return <>{children}</>;
}
