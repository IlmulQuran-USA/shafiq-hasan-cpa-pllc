import { SiteChrome } from "@/components/layout/site-chrome";

/**
 * Layout of every public page.
 *
 * `ensureStatic = "navigation"` makes `next build` (and `next dev`) fail if any
 * public page reads request data or uncached data, so every public page stays
 * static and served from the CDN. Never remove this line or weaken its value
 * (`docs/00-PERFORMANCE.md` §1).
 *
 * The header, footer and the rest of the frame are in <SiteChrome />, shared with
 * the 404 page (`src/app/not-found.tsx`).
 */
export const ensureStatic = "navigation";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return <SiteChrome>{children}</SiteChrome>;
}
