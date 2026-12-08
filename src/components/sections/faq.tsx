import { ChevronDown } from "lucide-react";
import { ContentText } from "@/components/preview/content-text";
import { SectionHeader } from "./section-header";
import type { SectionProps } from "./types";

/**
 * Questions and answers as native <details> (docs/00-PERFORMANCE.md: HTML before
 * JavaScript). The answer opens smoothly and the chevron turns (DESIGN.md §9); the
 * answers are in the page, so search engines and in-page search find them.
 */
export function Faq({ section, headingId }: SectionProps<"faq">) {
  return (
    <div className="narrow">
      <SectionHeader heading={section.heading} headingId={headingId} center />
      <div className="faq-list reveal-group">
        {section.items.map((item, i) => (
          <details key={i} className="faq-item details-motion">
            <summary className="faq-question">
              <span>
                <ContentText text={item.q} />
              </span>
              <ChevronDown aria-hidden="true" focusable="false" className="details-chevron" />
            </summary>
            <div className="faq-answer">
              <p>
                <ContentText text={item.a} />
              </p>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
