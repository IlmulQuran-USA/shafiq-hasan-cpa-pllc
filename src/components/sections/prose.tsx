import { ContentText } from "@/components/preview/content-text";
import { LinkedText } from "@/components/preview/linked-text";
import type { SectionProps } from "./types";

/**
 * Long-form text (Privacy Policy, Disclaimer): H2 and paragraph blocks in the order
 * of the content file, in the narrow column at a readable line length. The blocks
 * are the firm's legal wording, so nothing is merged, reordered or reworded here.
 * The section has no heading of its own (the banner holds the H1), so the
 * SectionRenderer does not label it. The firm's email and phone become tap links;
 * the column starts at the banner's left edge, so the text does not jump sideways.
 */
export function Prose({ section, site }: SectionProps<"prose">) {
  if (section.blocks.length === 0) return null;
  return (
    <div className="narrow narrow-start prose-legal">
      {section.blocks.map(([tag, text], i) =>
        tag === "h2" ? (
          <h2 key={i}>
            <ContentText text={text} />
          </h2>
        ) : (
          <p key={i}>
            <LinkedText text={text} site={site} />
          </p>
        ),
      )}
    </div>
  );
}
