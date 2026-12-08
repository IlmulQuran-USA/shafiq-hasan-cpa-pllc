import type { ReactNode } from "react";
import type { ContentMode, GlobalContent, PreparedPage } from "@/lib/content";
import { HiddenOnLiveNote } from "@/components/preview/hidden-on-live-note";
import { ReviewNote } from "@/components/preview/review-note";
import { cn } from "@/lib/utils";
import { CardGrid } from "./card-grid";
import { ContactFormSection } from "./contact-form-section";
import { Faq } from "./faq";
import { Features } from "./features";
import { Hero } from "./hero";
import { IconGrid } from "./icon-grid";
import { notBuilt } from "./not-built";
import { Reviews } from "./reviews";
import { Split } from "./split";
import { States } from "./states";
import { StatsBand } from "./stats-band";
import { Steps } from "./steps";
import { TextBlock } from "./text-block";
import type { SectionType, Tone } from "./types";

type PreparedSectionEntry = PreparedPage["sections"][number];

/**
 * Background of each section shown (DESIGN.md §5): hero and banner are light blue,
 * the stats band is blue, and every other section alternates white and light blue,
 * starting again with white after a band. Worked out over the sections actually
 * rendered, so a section hidden on the live site never leaves two neighbours with
 * the same background.
 */
export function sectionTones(types: readonly SectionType[]): Tone[] {
  const tones: Tone[] = [];
  let previous: Tone = "band";
  for (const type of types) {
    let tone: Tone;
    if (type === "hero" || type === "banner") tone = "light";
    else if (type === "stats") tone = "band";
    else tone = previous === "white" ? "light" : "white";
    tones.push(tone);
    previous = tone;
  }
  return tones;
}

/**
 * Renders a page's sections in order (docs/02-SITE-STRUCTURE.md "Section types →
 * components").
 *
 * The content rules (src/lib/content/rules.ts, shared with the content gate) have
 * already resolved variables, dropped hidden sections and optional items in
 * production, and checked the photos, so this only displays the result. In preview
 * mode each section that awaits the firm's review gets the blue note, and a
 * `hide_if_todo` section gets the "hidden on the live site" note.
 *
 * An unknown section type cannot get through: the schema refuses it when the content
 * is parsed, the `switch` below must cover every type (typecheck), and a type that is
 * not built yet throws while the page is prerendered, which fails the build.
 */
export function SectionRenderer({
  sections,
  site,
  mode,
}: {
  sections: readonly PreparedSectionEntry[];
  site: GlobalContent;
  mode: ContentMode;
}) {
  const tones = sectionTones(sections.map((s) => s.section.type));
  return (
    <>
      {sections.map((entry, index) => {
        const type = entry.section.type;
        const headingId = `section-${index + 1}-title`;
        const labelled = hasHeading(entry);
        return (
          <section
            key={index}
            aria-labelledby={labelled ? headingId : undefined}
            data-section={type}
            className={cn("page-section", `section-${type.replace("_", "-")}`, `tone-${tones[index]}`)}
          >
            <div className="container-site">
              {mode === "preview" && entry.needsReview && <ReviewNote reason={entry.needsReview} />}
              {mode === "preview" && entry.hiddenOnLive && <HiddenOnLiveNote />}
              {renderSection(entry, { headingId, site, mode })}
            </div>
          </section>
        );
      })}
    </>
  );
}

function hasHeading(entry: PreparedSectionEntry): boolean {
  const s = entry.section;
  return "heading" in s && typeof s.heading === "string" && s.heading !== "";
}

function renderSection(
  entry: PreparedSectionEntry,
  shared: { headingId: string; site: GlobalContent; mode: ContentMode },
): ReactNode {
  const section = entry.section;
  switch (section.type) {
    case "hero":
      return <Hero section={section} {...shared} />;
    case "stats":
      return <StatsBand section={section} {...shared} />;
    case "text":
      return <TextBlock section={section} {...shared} />;
    case "split":
      return <Split section={section} {...shared} />;
    case "cards":
      return <CardGrid section={section} {...shared} />;
    case "icon_grid":
      return <IconGrid section={section} {...shared} />;
    case "steps":
      return <Steps section={section} {...shared} />;
    case "features":
      return <Features section={section} {...shared} />;
    case "reviews":
      return <Reviews section={section} {...shared} />;
    case "states":
      return <States section={section} {...shared} />;
    case "faq":
      return <Faq section={section} {...shared} />;
    case "contact_form":
      return <ContactFormSection section={section} {...shared} />;
    // Built in Phase 3b / 3c. Rendering one before then fails the build.
    case "banner":
    case "profile":
    case "team":
    case "booking":
    case "quotes":
    case "checklist":
    case "pricing_note":
    case "prose":
    case "highlights":
      return notBuilt(section.type);
    default: {
      const unknown: never = section;
      throw new Error(`Unknown section type: ${JSON.stringify((unknown as { type?: unknown }).type)}`);
    }
  }
}
