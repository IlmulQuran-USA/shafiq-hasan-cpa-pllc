import { ContentText } from "@/components/preview/content-text";
import { SectionHeader } from "./section-header";
import type { SectionProps } from "./types";

/**
 * How working together goes: numbered steps (DESIGN.md §7: number in a primary
 * circle with white text), joined by a line. Across on wide screens, down on phones.
 * The number is the list order, so it is not read twice by screen readers.
 */
export function Steps({ section, headingId }: SectionProps<"steps">) {
  return (
    <>
      <SectionHeader heading={section.heading} headingId={headingId} center />
      <ol className="steps-list reveal-group">
        {section.items.map((item, i) => (
          <li key={i} className="step">
            <span aria-hidden="true" className="step-number">
              {i + 1}
            </span>
            <div className="step-copy">
              <h3>
                <ContentText text={item.title} />
              </h3>
              <p>
                <ContentText text={item.text} />
              </p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
