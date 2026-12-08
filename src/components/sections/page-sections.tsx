import { CtaBand } from "@/components/layout/cta-band";
import { getContentMode, getSite, type PreparedPage } from "@/lib/content";
import { SectionRenderer } from "./section-renderer";
import type { PageExtras } from "./types";

/**
 * The body of a content page: its sections in order, then the CTA band unless the
 * page's JSON says `"no_cta": true` (docs/02-SITE-STRUCTURE.md). The layout renders
 * <main>; this renders what goes inside it. `extras` adds the service pages'
 * breadcrumbs, banner credentials and related links.
 */
export function PageSections({ page, extras }: { page: PreparedPage; extras?: PageExtras }) {
  const site = getSite();
  // "services/tax" → "page-services-tax": ids unique per page (see SectionRenderer).
  const prefix = `page-${page.key.replaceAll("/", "-")}`;
  return (
    <>
      <SectionRenderer sections={page.sections} site={site} mode={getContentMode()} extras={extras} idPrefix={prefix} />
      {!page.noCta && <CtaBand site={site} headingId={`${prefix}-cta-title`} />}
    </>
  );
}
