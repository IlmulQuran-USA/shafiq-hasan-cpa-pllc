import { CtaBand } from "@/components/layout/cta-band";
import { JsonLd } from "@/components/layout/json-ld";
import { getContentMode, getSite, type PreparedPage } from "@/lib/content";
import { accountingServiceJsonLd, PAGE_FACTS } from "@/lib/site/json-ld";
import { SectionRenderer } from "./section-renderer";
import type { PageExtras } from "./types";

/**
 * The body of a content page: its sections in order, then the CTA band unless the
 * page's JSON says `"no_cta": true` (docs/02-SITE-STRUCTURE.md). The layout renders
 * <main>; this renders what goes inside it. `extras` adds the service pages'
 * breadcrumbs, banner credentials and related links.
 *
 * Each page carries the firm's `AccountingService` JSON-LD with only the facts that
 * page shows (src/lib/site/json-ld.ts, PAGE_FACTS).
 */
export function PageSections({ page, extras }: { page: PreparedPage; extras?: PageExtras }) {
  const site = getSite();
  // "services/tax" → "page-services-tax": ids unique per page (see SectionRenderer).
  const prefix = `page-${page.key.replaceAll("/", "-")}`;
  return (
    <>
      <SectionRenderer sections={page.sections} site={site} mode={getContentMode()} extras={extras} idPrefix={prefix} />
      {!page.noCta && <CtaBand site={site} headingId={`${prefix}-cta-title`} />}
      <JsonLd data={accountingServiceJsonLd(site, PAGE_FACTS[page.key])} />
    </>
  );
}
