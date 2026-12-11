import type { ReactNode } from "react";
import { MobileBottomBar } from "@/components/layout/mobile-bottom-bar";
import { MobileMenu } from "@/components/layout/mobile-menu";
import { PreviewBar } from "@/components/layout/preview-bar";
import { SearchDialog } from "@/components/layout/search-dialog";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SkipLink } from "@/components/layout/skip-link";
import { TopBar } from "@/components/layout/top-bar";
import { VisitBeacon } from "@/components/layout/visit-beacon";
import { PageTransition } from "@/components/motion/page-transition";
import { getContentMode, getSite } from "@/lib/content";
import { counterOn } from "@/lib/visits/hosts";

/**
 * Everything around a public page's content: skip link, preview bar, top bar,
 * header, mobile menu, search, <main>, footer and the mobile bottom bar. Used by the
 * public pages' layout (`src/app/(site)/layout.tsx`) and by the 404 page
 * (`src/app/not-found.tsx`), which renders outside that layout, so both look the
 * same. Static: content comes from the JSON imports only.
 *
 * The CTA band is not here: each page renders <CtaBand /> unless its JSON says
 * "no_cta". Only the page content cross-fades on navigation (DESIGN.md §9).
 *
 * The visit counter's beacon only when the firm's setting is "on" (read when the site
 * is built, docs/admin-v2-plan.md G6); "off", the default, renders nothing.
 */
export function SiteChrome({ children }: { children: ReactNode }) {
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
      {counterOn() && <VisitBeacon />}
    </div>
  );
}
