import { MobileBottomBar } from "@/components/layout/mobile-bottom-bar";
import { MobileMenu } from "@/components/layout/mobile-menu";
import { PreviewBar } from "@/components/layout/preview-bar";
import { SearchDialog } from "@/components/layout/search-dialog";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SkipLink } from "@/components/layout/skip-link";
import { TopBar } from "@/components/layout/top-bar";
import { PageTransition } from "@/components/motion/page-transition";
import { getContentMode, getSite } from "@/lib/content";

/**
 * Layout of every public page.
 *
 * `ensureStatic = "navigation"` makes `next build` (and `next dev`) fail if any
 * public page reads request data or uncached data, so every public page stays
 * static and served from the CDN. Never remove this line or weaken its value
 * (`docs/00-PERFORMANCE.md` §1).
 *
 * The CTA band is not here: a layout cannot know which page it wraps without
 * request data, so each page renders <CtaBand /> unless its JSON says "no_cta".
 * Only the page content cross-fades on navigation (DESIGN.md §9).
 */
export const ensureStatic = "navigation";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  const site = getSite();
  return (
    <div className="site-shell">
      <SkipLink label={site.ui.skip_link} />
      {getContentMode() === "preview" && <PreviewBar />}
      <TopBar site={site} />
      <SiteHeader site={site} />
      <MobileMenu site={site} />
      <SearchDialog site={site} />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <PageTransition>{children}</PageTransition>
      </main>
      <SiteFooter site={site} />
      <MobileBottomBar site={site} />
    </div>
  );
}
