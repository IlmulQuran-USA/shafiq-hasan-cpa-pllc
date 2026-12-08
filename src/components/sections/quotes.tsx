import { MessageCircle } from "lucide-react";
import { ContentText } from "@/components/preview/content-text";
import { cn } from "@/lib/utils";
import { SectionHeader } from "./section-header";
import type { SectionProps } from "./types";

/**
 * "Sound familiar?": worries a visitor may have, in their own words, so they see the
 * page is for them. These are not client reviews: no name, no stars, no attribution,
 * so nobody can read them as testimonials. Quote-box look (DESIGN.md §7); `<q>` adds
 * the quotation marks.
 */
export function Quotes({ section, headingId }: SectionProps<"quotes">) {
  const count = section.items.length;
  return (
    <>
      <SectionHeader heading={section.heading} headingId={headingId} center />
      <ul className={cn("quote-list reveal-group", count >= 3 ? "quote-cols-3" : count === 2 && "quote-cols-2")}>
        {section.items.map((item, i) => (
          <li key={i} className="quote-box quote-item">
            <MessageCircle aria-hidden="true" focusable="false" className="quote-icon" />
            <q>
              <ContentText text={item} />
            </q>
          </li>
        ))}
      </ul>
    </>
  );
}
