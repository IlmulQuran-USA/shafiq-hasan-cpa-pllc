import { ContentText } from "@/components/preview/content-text";
import type { SectionProps } from "./types";

/**
 * Long-form text (Privacy Policy, Disclaimer): H2 and paragraph blocks in the order
 * of the content file, in the narrow column at a readable line length. The blocks
 * are the firm's legal wording, so nothing is merged, reordered or reworded here.
 * The section has no heading of its own (the banner holds the H1), so the
 * SectionRenderer does not label it.
 */
export function Prose({ section }: SectionProps<"prose">) {
  if (section.blocks.length === 0) return null;
  return (
    <div className="narrow prose-legal">
      {section.blocks.map(([tag, text], i) =>
        tag === "h2" ? (
          <h2 key={i}>
            <ContentText text={text} />
          </h2>
        ) : (
          <p key={i}>
            <ContentText text={text} />
          </p>
        ),
      )}
    </div>
  );
}
