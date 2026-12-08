import { ContentText } from "@/components/preview/content-text";
import { Eyebrow } from "@/components/ui/eyebrow";
import { cn } from "@/lib/utils";

/**
 * Eyebrow, H2 and intro of a section. Fades and rises into view as it is scrolled to
 * (DESIGN.md §9); the eyebrow dash grows at the same time.
 */
export function SectionHeader({
  eyebrow,
  heading,
  intro,
  headingId,
  center = false,
  className,
}: {
  eyebrow?: string;
  heading?: string;
  intro?: string;
  headingId: string;
  center?: boolean;
  className?: string;
}) {
  if (!eyebrow && !heading && !intro) return null;
  return (
    <header className={cn("section-header reveal", center && "section-header-center", className)}>
      {eyebrow && (
        <Eyebrow reveal className={center ? "justify-center" : undefined}>
          <ContentText text={eyebrow} />
        </Eyebrow>
      )}
      {heading && (
        <h2 id={headingId}>
          <ContentText text={heading} />
        </h2>
      )}
      {intro && (
        <p className="section-intro">
          <ContentText text={intro} />
        </p>
      )}
    </header>
  );
}
