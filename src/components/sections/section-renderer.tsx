import type { ReactNode } from "react";
import type { ContentMode, GlobalContent, PreparedPage } from "@/lib/content";
import { HiddenOnLiveNote } from "@/components/preview/hidden-on-live-note";
import { ReviewNote } from "@/components/preview/review-note";
import { ContentError } from "@/lib/content/rules";
import { cn } from "@/lib/utils";
import { Banner } from "./banner";
import { Booking } from "./booking";
import { CardGrid } from "./card-grid";
import { Checklist } from "./checklist";
import { Faq } from "./faq";
import { Features } from "./features";
import { Hero } from "./hero";
import { Highlights } from "./highlights";
import { IconGrid } from "./icon-grid";
import { PricingNote } from "./pricing-note";
import { Profile } from "./profile";
import { Prose } from "./prose";
import { Quotes } from "./quotes";
import { RelatedLinks } from "./related-links";
import { Reviews } from "./reviews";
import { Split } from "./split";
import { States } from "./states";
import { StatsBand } from "./stats-band";
import { Steps } from "./steps";
import { Team } from "./team";
import { TextBlock } from "./text-block";
import type { PageExtras, SectionType, Tone } from "./types";

type PreparedSectionEntry = PreparedPage["sections"][number];

/** What the page shows, in order: its content sections, plus the related-links row. */
type Slot = { kind: "content"; entry: PreparedSectionEntry } | { kind: "related" };

/** Kinds of section for the background rhythm: content types and the related-links row. */
export type ToneKind = SectionType | "related";

/**
 * Background of each section shown (DESIGN.md §5): hero and banner are light blue,
 * the stats band is blue, and every other section alternates white and light blue,
 * starting again with white after a band. Worked out over the sections actually
 * rendered, so a section hidden on the live site never leaves two neighbours with
 * the same background.
 */
export function sectionTones(types: readonly ToneKind[]): Tone[] {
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
 * is parsed, and the `switch` below must cover every type (typecheck).
 */
export function SectionRenderer({
  sections,
  site,
  mode,
  extras = {},
  idPrefix = "section",
}: {
  sections: readonly PreparedSectionEntry[];
  site: GlobalContent;
  mode: ContentMode;
  /**
   * Start of every heading id (and the form field ids built on it). Unique per page:
   * with Cache Components, Next.js keeps up to three earlier pages in the document,
   * hidden by <Activity>, so ids shared between pages would collide and a section
   * could be labelled by a hidden page's heading.
   */
  idPrefix?: string;
  /** Breadcrumbs, banner credentials and related links (service pages). */
  extras?: PageExtras;
}) {
  const slots = withRelated(sections, extras);
  const tones = sectionTones(slots.map((s) => (s.kind === "related" ? "related" : s.entry.section.type)));
  return (
    <>
      {slots.map((slot, index) => {
        const headingId = `${idPrefix}-${index + 1}-title`;
        if (slot.kind === "related") {
          return (
            <section
              key={index}
              aria-labelledby={headingId}
              data-extra="related"
              className={cn("page-section section-related", `tone-${tones[index]}`)}
            >
              <div className="container-site">
                <RelatedLinks related={extras.related!} headingId={headingId} />
              </div>
            </section>
          );
        }
        const entry = slot.entry;
        const type = entry.section.type;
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
              {renderSection(entry, { headingId, site, mode }, extras)}
            </div>
          </section>
        );
      })}
    </>
  );
}

/** The content sections, with the related-links row before the first FAQ (or last). */
function withRelated(sections: readonly PreparedSectionEntry[], extras: PageExtras): Slot[] {
  const slots: Slot[] = sections.map((entry) => ({ kind: "content", entry }));
  if (!extras.related || extras.related.links.length === 0) return slots;
  const faq = slots.findIndex((s) => s.kind === "content" && s.entry.section.type === "faq");
  slots.splice(faq === -1 ? slots.length : faq, 0, { kind: "related" });
  return slots;
}

function hasHeading(entry: PreparedSectionEntry): boolean {
  const s = entry.section;
  return "heading" in s && typeof s.heading === "string" && s.heading !== "";
}

function renderSection(
  entry: PreparedSectionEntry,
  shared: { headingId: string; site: GlobalContent; mode: ContentMode },
  extras: PageExtras,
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
    case "contact_form": {
      // The page passes the form in (PageExtras.contactForm), so only pages with a
      // form carry its JavaScript.
      const Form = extras.contactForm;
      if (!Form) throw new ContentError("A contact_form section needs extras.contactForm from its page (src/app/(site)/…/page.tsx).");
      return <Form section={section} {...shared} />;
    }
    case "banner":
      return <Banner section={section} {...shared} extras={extras} />;
    case "profile":
      return <Profile section={section} {...shared} />;
    case "team":
      return <Team section={section} {...shared} />;
    case "quotes":
      return <Quotes section={section} {...shared} />;
    case "checklist":
      return <Checklist section={section} {...shared} />;
    case "pricing_note":
      return <PricingNote section={section} {...shared} />;
    case "highlights":
      return <Highlights section={section} {...shared} />;
    case "booking":
      return <Booking section={section} {...shared} />;
    case "prose":
      return <Prose section={section} {...shared} />;
    default: {
      const unknown: never = section;
      throw new Error(`Unknown section type: ${JSON.stringify((unknown as { type?: unknown }).type)}`);
    }
  }
}
