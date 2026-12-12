import type { ReactNode } from "react";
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
 * The visit counter's beacon, only in a build with the firm's setting "on"
 * (`process.env.VISIT_COUNTER`, written into the build by next.config.ts from
 * content/site.json). With "off" this branch is dead code, so the beacon's JavaScript is
 * not part of any public page at all. `require`, not `await import()`: a top-level await
 * would make this module async, and the browser runtime of every page would grow by the
 * code that handles async modules.
 */
const VisitBeacon: typeof import("@/components/layout/visit-beacon").VisitBeacon | null =
  process.env.VISIT_COUNTER === "on"
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      require("@/components/layout/visit-beacon").VisitBeacon
    : null;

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
 * The visit counter's beacon only when the firm's setting is "on" (docs/admin-v2-plan.md
 * G6); "off", the default, renders nothing and ships none of its code.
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
      {/* Off: exactly the tree without the counter (not even a `null` in the page's data). */}
      {VisitBeacon ? (
        <>
          <MobileBottomBar site={site} />
          <VisitBeacon />
        </>
      ) : (
        <MobileBottomBar site={site} />
      )}
    </div>
  );
}
