import { CircleCheck } from "lucide-react";
import { ContentText } from "@/components/preview/content-text";
import { cn } from "@/lib/utils";
import { SectionHeader } from "./section-header";
import type { SectionProps } from "./types";

/** More items than this get a third column on desktops. */
const LONG = 6;

/**
 * What a service includes: a list with a blue check on each row. CSS columns (not a
 * grid) fill top to bottom, so an odd count never leaves one item alone on a last
 * row: one column on phones, two on tablets, three on desktops for long lists.
 */
export function Checklist({ section, headingId }: SectionProps<"checklist">) {
  return (
    <>
      <SectionHeader heading={section.heading} headingId={headingId} center />
      <ul className={cn("checklist reveal-group", section.items.length > LONG && "checklist-long")}>
        {section.items.map((item, i) => (
          <li key={i} className="checklist-item">
            <CircleCheck aria-hidden="true" focusable="false" className="checklist-icon" />
            <span>
              <ContentText text={item} />
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
