import { LinkedText } from "@/components/preview/linked-text";
import { cn } from "@/lib/utils";
import { ContentLink } from "./content-link";
import { SectionHeader } from "./section-header";
import type { SectionProps } from "./types";

/**
 * Heading and paragraphs in the narrow text column, optionally centred, with a text
 * link. Not centred, the column starts at the left edge like every section heading
 * and the banner. The firm's email and phone in the text are tap links.
 */
export function TextBlock({ section, headingId, site }: SectionProps<"text">) {
  const center = section.center === true;
  return (
    <div className={cn("narrow", center ? "text-center" : "narrow-start")}>
      <SectionHeader eyebrow={section.eyebrow} heading={section.heading} headingId={headingId} center={center} />
      <div className="prose-block reveal">
        {section.paragraphs.map((p, i) => (
          <p key={i}>
            <LinkedText text={p} site={site} />
          </p>
        ))}
      </div>
      {section.link && (
        <p className={cn("section-link reveal", center && "justify-center")}>
          <ContentLink link={section.link} site={site} />
        </p>
      )}
    </div>
  );
}
