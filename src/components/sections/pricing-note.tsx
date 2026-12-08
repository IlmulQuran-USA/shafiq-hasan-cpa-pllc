import { ContentText } from "@/components/preview/content-text";
import { ButtonLink } from "@/components/ui/button";
import { pageHref } from "@/lib/site/routes";
import type { SectionProps } from "./types";

/**
 * How fees work for a service, in the narrow column: a pricing box (DESIGN.md §7:
 * light blue with a 4px tertiary line; white on a light section). Only the firm's
 * own words: while the text is a TODO the preview shows it in yellow and the
 * production build refuses the page.
 *
 * "How much?" is the moment of highest intent, so the box carries the section's one
 * primary button: Free Consultation, with the label and page of the header button
 * (`site.json` → `nav_button`; owner decision F12, 2026-12-08).
 */
export function PricingNote({ section, headingId, site }: SectionProps<"pricing_note">) {
  return (
    <div className="narrow">
      <div className="quote-box pricing-box reveal">
        <h2 id={headingId}>
          <ContentText text={section.heading} />
        </h2>
        <p>
          <ContentText text={section.text} />
        </p>
        <p className="pricing-action">
          <ButtonLink href={pageHref(site.nav_button.page)}>
            <ContentText text={site.nav_button.label} />
          </ButtonLink>
        </p>
      </div>
    </div>
  );
}
