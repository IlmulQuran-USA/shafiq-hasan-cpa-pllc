import { ContentText } from "@/components/preview/content-text";
import type { SectionProps } from "./types";

/**
 * Blue band of key numbers (DESIGN.md §7). The numbers never count up (§9 rule 7).
 * On a desktop the band is on the first screen, so it does not animate in there;
 * on phones it is further down and fades in with the scroll like other content.
 * An `optional` number that is still missing is dropped by the content rules in
 * production; the rest stay centred.
 */
export function StatsBand({ section }: SectionProps<"stats">) {
  return (
    <ul className="stats-list reveal-group-phone">
      {section.items.map((item, i) => (
        <li key={i} className="stats-item">
          <p className="stats-value">
            <ContentText text={item.value} />
          </p>
          <p className="stats-label">
            <ContentText text={item.label} />
          </p>
        </li>
      ))}
    </ul>
  );
}
