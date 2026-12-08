import { MapPin } from "lucide-react";
import { ContentText } from "@/components/preview/content-text";
import { SectionHeader } from "./section-header";
import type { SectionProps } from "./types";

/**
 * Service area: the states from `business.states_served`, as a list. No map: there
 * is no map file in the content, and a drawn map of every state would add weight for
 * the same information.
 */
export function States({ section, headingId }: SectionProps<"states">) {
  return (
    <div className="states-grid">
      <div>
        <SectionHeader heading={section.heading} headingId={headingId} />
        {section.text && (
          <p className="reveal">
            <ContentText text={section.text} />
          </p>
        )}
      </div>
      <ul className="states-list reveal-group">
        {section.states.map((state, i) => (
          <li key={i} className="state-item">
            <MapPin aria-hidden="true" focusable="false" />
            <span>
              <ContentText text={state} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
