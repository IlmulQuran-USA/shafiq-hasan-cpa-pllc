import { ContentText } from "@/components/preview/content-text";
import { cn } from "@/lib/utils";
import { SectionHeader } from "./section-header";
import { SectionImage } from "./section-image";
import type { SectionProps } from "./types";

/**
 * Photo beside text, with an optional quote box (DESIGN.md §7: light blue, 4px
 * tertiary line). The photo comes first on phones; on wider screens it is on the left,
 * or on the right with `flip`.
 */
export function Split({ section, headingId, mode }: SectionProps<"split">) {
  return (
    <div className={cn("split-grid", section.flip && "split-flip")}>
      {section.image && (
        <SectionImage
          image={section.image}
          ratio="4/3"
          mode={mode}
          sizes="(max-width: 760px) calc(100vw - 48px), (max-width: 1248px) calc(50vw - 56px), 568px"
          className="split-media reveal"
        />
      )}
      <div className="split-copy">
        <SectionHeader eyebrow={section.eyebrow} heading={section.heading} headingId={headingId} />
        <div className="prose-block reveal">
          {section.paragraphs.map((p, i) => (
            <p key={i}>
              <ContentText text={p} />
            </p>
          ))}
        </div>
        {section.quote && (
          <figure className="quote-box reveal">
            <blockquote>
              <p>
                <ContentText text={section.quote.text} />
              </p>
            </blockquote>
            <figcaption>
              <ContentText text={section.quote.by} />
            </figcaption>
          </figure>
        )}
      </div>
    </div>
  );
}
