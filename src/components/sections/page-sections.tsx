import { CtaBand } from "@/components/layout/cta-band";
import { getContentMode, getSite, type PreparedPage } from "@/lib/content";
import { SectionRenderer } from "./section-renderer";

/**
 * The body of a content page: its sections in order, then the CTA band unless the
 * page's JSON says `"no_cta": true` (docs/02-SITE-STRUCTURE.md). The layout renders
 * <main>; this renders what goes inside it.
 */
export function PageSections({ page }: { page: PreparedPage }) {
  const site = getSite();
  return (
    <>
      <SectionRenderer sections={page.sections} site={site} mode={getContentMode()} />
      {!page.noCta && <CtaBand site={site} />}
    </>
  );
}
