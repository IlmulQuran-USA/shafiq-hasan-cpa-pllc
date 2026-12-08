import { ContentText } from "@/components/preview/content-text";
import { SectionHeader } from "./section-header";
import { cn } from "@/lib/utils";
import { SectionImage, imageShown } from "./section-image";
import type { SectionProps } from "./types";

/**
 * The industries the firm knows best: photo and text side by side, alternating sides
 * on wider screens, photo first on phones. `hide_if_todo`: the live site shows it
 * only once the firm has written every item.
 */
export function Highlights({ section, headingId, mode }: SectionProps<"highlights">) {
  return (
    <>
      <SectionHeader heading={section.heading} headingId={headingId} center />
      <ul className="highlight-list">
        {section.items.map((item, i) => (
          <li key={i} className={cn("highlight-row", !imageShown(item.image, mode) && "highlight-row-text")}>
            {imageShown(item.image, mode) && (
              <SectionImage
                image={item.image}
                ratio="4/3"
                mode={mode}
                sizes="(max-width: 760px) calc(100vw - 48px), (max-width: 1248px) calc(50vw - 56px), 568px"
                className="highlight-media reveal"
              />
            )}
            <div className="highlight-copy reveal">
              <h3 className="card-title">
                <ContentText text={item.title} />
              </h3>
              <p>
                <ContentText text={item.text} />
              </p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
