import type { ComponentType } from "react";
import type { ContentMode, GlobalContent, PreparedSection } from "@/lib/content";

export type SectionType = PreparedSection["type"];

/** One section type, as the content rules prepared it (variables resolved, items filtered). */
export type SectionOf<T extends SectionType> = Extract<PreparedSection, { type: T }>;

/**
 * Background of a section (DESIGN.md §5): white and light blue alternate; the stats
 * band is blue. Worked out by the SectionRenderer over the sections actually shown.
 */
export type Tone = "white" | "light" | "band";

export interface SectionProps<T extends SectionType> {
  section: SectionOf<T>;
  /** id for the section's heading; the <section> is labelled by it. */
  headingId: string;
  site: GlobalContent;
  mode: ContentMode;
}

/** A photo slot after the content rules: `exists` says whether the file is in public/images. */
export type SectionImageData = NonNullable<SectionOf<"hero">["image"]>;

/** A link in the content: to a page of the site, or to an address. */
export type ContentLinkData = NonNullable<SectionOf<"text">["link"]>;

/** One step of a breadcrumb trail: a label from site.json `nav` and its address. */
export interface Crumb {
  label: string;
  href: string;
}

/**
 * Parts a page adds around its content sections, built from site.json only (never
 * new copy): the service pages use breadcrumbs, credentials and related links; the
 * Services overview the credentials; the 404 page the banner links.
 */
export interface PageExtras {
  /** Breadcrumb trail at the top of the banner; the last step is the page itself. */
  breadcrumbs?: Crumb[];
  /** Show `business.credentials` as text under the banner buttons. */
  bannerCredentials?: boolean;
  /** Text links under the banner buttons (the 404 page: Services and Contact). */
  bannerLinks?: Crumb[];
  /** A row of links to related pages, placed before the FAQ (or last, without one). */
  related?: { heading: string; links: Crumb[] };
  /**
   * The lead form section (`ContactFormSection`), passed only by the three pages that
   * show a form (Home, Contact, Free Consultation). The shared renderer does not import
   * it, so the form's JavaScript is not in the other pages' bundles
   * (docs/00-PERFORMANCE.md §3).
   */
  contactForm?: ComponentType<SectionProps<"contact_form">>;
}
