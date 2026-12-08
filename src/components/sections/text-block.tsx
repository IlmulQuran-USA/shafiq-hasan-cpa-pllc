import { ContentText } from "@/components/preview/content-text";
import { cn } from "@/lib/utils";
import { ContentLink } from "./content-link";
import { SectionHeader } from "./section-header";
import type { SectionProps } from "./types";

/** Heading and paragraphs in the narrow text column, optionally centred, with a text link. */
export function TextBlock({ section, headingId, site }: SectionProps<"text">) {
  const center = section.center === true;
  return (
    <div className={cn("narrow", center && "text-center")}>
      <SectionHeader eyebrow={section.eyebrow} heading={section.heading} headingId={headingId} center={center} />
      <div className="prose-block reveal">
        {section.paragraphs.map((p, i) => (
          <p key={i}>
            <ContentText text={p} />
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
