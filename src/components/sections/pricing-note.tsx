import { ContentText } from "@/components/preview/content-text";
import type { SectionProps } from "./types";

/**
 * How fees work for a service, in the narrow column: a pricing box (DESIGN.md §7:
 * light blue with a 4px tertiary line; white on a light section). Only the firm's
 * own words: while the text is a TODO the preview shows it in yellow and the
 * production build refuses the page.
 */
export function PricingNote({ section, headingId }: SectionProps<"pricing_note">) {
  return (
    <div className="narrow">
      <div className="quote-box pricing-box reveal">
        <h2 id={headingId}>
          <ContentText text={section.heading} />
        </h2>
        <p>
          <ContentText text={section.text} />
        </p>
      </div>
    </div>
  );
}
