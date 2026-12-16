/**
 * Zod schemas for everything in `content/`. A file that does not match fails the
 * build (`docs/03-CONTENT.md`). Objects are strict so a mistyped key is caught
 * instead of silently ignored.
 *
 * No `server-only` here: the content gate (`scripts/check-content.ts`) imports
 * this module from Node.
 */
import { z } from "zod";

/** Every page file in `content/pages/`, by its path without `.json`. */
export const PAGE_KEYS = [
  "index",
  "about",
  "services",
  "services/accounting-bookkeeping",
  "services/tax",
  "services/payroll",
  "services/irs-representation",
  "services/business-formation-consulting",
  "industries",
  "contact",
  "free-consultation",
  "career",
  "privacy",
  "disclaimer",
  "thank-you",
  "404",
] as const;
export type PageKey = (typeof PAGE_KEYS)[number];

export const SERVICE_SLUGS = [
  "accounting-bookkeeping",
  "tax",
  "payroll",
  "irs-representation",
  "business-formation-consulting",
] as const;
export type ServiceSlug = (typeof SERVICE_SLUGS)[number];

/** Icon keys used in the content. Phase 3 maps each one to a Lucide icon. */
export const ICON_KEYS = [
  "shield",
  "briefcase",
  "chart",
  "book",
  "file",
  "ledger",
  "payroll",
  "building",
  "user",
  "tag",
  "calendar",
  "laptop",
  "map",
  "chat",
  "store",
  "utensils",
  "truck",
  "community",
  "paw",
  "lock",
] as const;

// ── Shared pieces ──────────────────────────────────────────────────────────

/** Visible copy. May hold `{{path}}` variables and `{{TODO: …}}` markers. */
const Text = z.string();
const PageRef = z.enum(PAGE_KEYS);
const Icon = z.enum(ICON_KEYS);

export const ImageSchema = z.strictObject({
  file: z.string().min(1),
  alt: z.string(),
  ref: z.string(),
  required: z.boolean().optional(),
});

const PageLink = z.strictObject({ label: Text, page: PageRef });
const HrefLink = z.strictObject({ label: Text, href: z.string() });
const Link = z.union([PageLink, HrefLink]);

const ButtonStyle = z.enum(["primary", "outline", "light", "outline-light"]);
const Button = z.union([
  z.strictObject({ label: Text, style: ButtonStyle, page: PageRef }),
  z.strictObject({ label: Text, style: ButtonStyle, action: z.literal("call") }),
]);

const Quote = z.strictObject({ text: Text, by: Text });

/** Keys every section may carry (see the markers table in `docs/03-CONTENT.md`). */
const base = {
  review: z.string().min(1).optional(),
  /** Only the firm's written approval allows this. Never set it in code or by hand. */
  reviewed: z.literal(true).optional(),
  hide_if_todo: z.boolean().optional(),
};

const section = <T extends string, S extends z.ZodRawShape>(type: T, shape: S) =>
  z.strictObject({ type: z.literal(type), ...base, ...shape });

// ── Section types (`docs/02-SITE-STRUCTURE.md`) ────────────────────────────

export const HeroSection = section("hero", {
  eyebrow: Text.optional(),
  heading: Text,
  text: Text.optional(),
  buttons: z.array(Button),
  trust: z.array(Text).optional(),
  image: ImageSchema.optional(),
});

export const BannerSection = section("banner", {
  eyebrow: Text.optional(),
  heading: Text,
  text: Text.optional(),
  button: PageLink.optional(),
  image: ImageSchema.optional(),
});

export const StatsSection = section("stats", {
  items: z.array(z.strictObject({ value: Text, label: Text, optional: z.boolean().optional() })),
});

export const TextSection = section("text", {
  eyebrow: Text.optional(),
  heading: Text.optional(),
  paragraphs: z.array(Text),
  link: Link.optional(),
  center: z.boolean().optional(),
});

export const SplitSection = section("split", {
  eyebrow: Text.optional(),
  heading: Text,
  paragraphs: z.array(Text),
  quote: Quote.optional(),
  image: ImageSchema.optional(),
  flip: z.boolean().optional(),
});

export const CardsSection = section("cards", {
  eyebrow: Text.optional(),
  heading: Text,
  intro: Text.optional(),
  items: z.array(z.strictObject({ title: Text, text: Text, page: PageRef, icon: Icon })),
});

export const IconGridSection = section("icon_grid", {
  eyebrow: Text.optional(),
  heading: Text,
  intro: Text.optional(),
  link: Link.optional(),
  grouped: z.boolean().optional(),
  /** Industry names from `site.json` → `industries`; all of them when absent. */
  only: z.array(z.string()).optional(),
});

export const StepsSection = section("steps", {
  heading: Text,
  items: z.array(z.strictObject({ title: Text, text: Text })),
});

export const FeaturesSection = section("features", {
  heading: Text,
  cols: z.union([z.literal(2), z.literal(3), z.literal(4)]).optional(),
  items: z.array(
    z.strictObject({ title: Text, text: Text, icon: Icon, optional: z.boolean().optional() }),
  ),
});

export const ReviewsSection = section("reviews", {
  heading: Text,
  items: z.array(z.strictObject({ quote: Text, name: Text, detail: Text })),
  link: Link.optional(),
});

export const StatesSection = section("states", {
  heading: Text,
  text: Text.optional(),
});

export const FaqSection = section("faq", {
  heading: Text,
  items: z.array(z.strictObject({ q: Text, a: Text })),
});

export const ContactFormSection = section("contact_form", {
  heading: Text,
  text: Text.optional(),
  variant: z.enum(["full", "short", "callback"]),
  with_details: z.boolean().optional(),
  image: ImageSchema.optional(),
});

export const ProfileSection = section("profile", {
  heading: Text,
  subtitle: Text.optional(),
  /** The bio; left out while the firm has none (Q6). Never an empty list. */
  paragraphs: z.array(Text).min(1).optional(),
  facts: z.array(z.strictObject({ value: Text, label: Text })).optional(),
  quote: Quote.optional(),
  image: ImageSchema,
});

export const TeamSection = section("team", {
  heading: Text,
  items: z.array(
    z.strictObject({ name: Text, role: Text, text: Text, image: ImageSchema.optional() }),
  ).min(1),
});

export const BookingSection = section("booking", {
  heading: Text,
  text: Text.optional(),
});

export const QuotesSection = section("quotes", {
  heading: Text,
  items: z.array(Text).min(1),
});

export const ChecklistSection = section("checklist", {
  heading: Text,
  items: z.array(Text).min(1),
});

export const PricingNoteSection = section("pricing_note", {
  heading: Text,
  text: Text,
});

export const ProseSection = section("prose", {
  blocks: z.array(z.tuple([z.enum(["h2", "p"]), Text])),
});

export const HighlightsSection = section("highlights", {
  heading: Text,
  items: z.array(z.strictObject({ title: Text, text: Text, image: ImageSchema.optional() })).min(1),
});

export const SectionSchema = z.discriminatedUnion("type", [
  HeroSection,
  BannerSection,
  StatsSection,
  TextSection,
  SplitSection,
  CardsSection,
  IconGridSection,
  StepsSection,
  FeaturesSection,
  ReviewsSection,
  StatesSection,
  FaqSection,
  ContactFormSection,
  ProfileSection,
  TeamSection,
  BookingSection,
  QuotesSection,
  ChecklistSection,
  PricingNoteSection,
  ProseSection,
  HighlightsSection,
]);

export const PageSchema = z.strictObject({
  title: Text,
  description: Text,
  noindex: z.boolean().optional(),
  no_cta: z.boolean().optional(),
  sections: z.array(SectionSchema).min(1),
});

// ── site.json ──────────────────────────────────────────────────────────────

const help = { _help: z.string().optional() };

const NavChild = z.strictObject({ label: Text, page: PageRef });
const NavItem = z.strictObject({
  label: Text,
  page: PageRef,
  children: z.array(NavChild).optional(),
});

export const SiteSchema = z.strictObject({
  ...help,
  business: z.strictObject({
    name: Text,
    name_display: Text,
    tagline: Text,
    owner: Text,
    owner_title: Text,
    phone: Text,
    phone_link: z.string(),
    /** The number for booking a free consultation (D31): written on the Free Consultation page only. */
    booking_phone: Text,
    booking_phone_link: z.string(),
    fax: Text,
    whatsapp_number: z.string(),
    email: Text,
    street: Text,
    city: Text,
    state: Text,
    zip: Text,
    country: Text,
    hours: Text,
    hours_schema: z.string(),
    /**
     * Days the office is closed (L9), as YYYY-MM-DD; empty by default. The admin's
     * "New for more than one business day", "Due today" and follow-up days skip them.
     */
    holidays: z.array(z.iso.date()),
    states_served: z.array(Text).min(1),
    map_link: z.string(),
    license_line: Text,
    credentials: z.array(Text),
    years_experience: Text,
    clients_served: Text,
    google_rating: Text,
    languages: Text,
  }),
  site: z.strictObject({
    domain: z.string(),
    language: z.string(),
    /** Legacy key of the old static builder. Not used. */
    default_og_image: z.string().optional(),
    copyright_year: Text,
  }),
  links: z.strictObject({
    client_portal: z.string(),
    booking_url: z.string(),
    facebook: z.string(),
    linkedin: z.string(),
    instagram: z.string(),
    google_profile: z.string(),
    /** Optional: the Contact page map. While it is a TODO the map is left out in both modes. */
    map_embed_url: z.string(),
  }),
  forms: z.strictObject({
    ...help,
    /** Legacy key of the old static builder. Not used. */
    form_action: z.string().optional(),
    notify_email: z.string(),
    /** Legacy key of the old static builder. Not used. */
    thank_you_page: z.string().optional(),
    /** Labels of the three lead forms (`docs/02-SITE-STRUCTURE.md` "Forms"). */
    labels: z.strictObject({
      ...help,
      name: Text,
      first_name: Text,
      last_name: Text,
      company: Text,
      email: Text,
      phone: Text,
      preferred_contact: Text,
      service: Text,
      service_placeholder: Text,
      /** Example text in the empty fields of the lead forms (placeholder attributes, plain text). */
      placeholders: z.strictObject({
        ...help,
        name: Text,
        first_name: Text,
        last_name: Text,
        company: Text,
        email: Text,
        phone: Text,
        message: Text,
        industry: Text,
        heard_about: Text,
      }),
      industry: Text,
      message: Text,
      heard_about: Text,
      reminders: Text,
      best_time: Text,
      /** Options of "Best time to call" (call-back form); the first is the default. */
      best_time_options: z.array(Text).min(1),
      consent: Text,
      send_message: Text,
      request_call: Text,
      preferred_contact_options: z.array(Text).min(1),
      service_options: z.array(Text).min(1),
      industry_first: Text,
      industry_last: Text,
      heard_about_options: z.array(Text).min(1),
      /** Field error texts, one per error code of `src/lib/forms/schema.ts`. */
      errors: z.strictObject({
        required: Text,
        choose: Text,
        email: Text,
        phone: Text,
        too_long: Text,
      }),
      /** Above the button when a field is wrong (announced to screen readers). */
      error_summary: Text,
      /** The send button's text while sending. */
      sending: Text,
      /** The spam check (Turnstile) failed: try again. */
      verify_failed: Text,
      /** Email and database both failed: shown with the Call link (`ui.cta_call`). */
      send_failed: Text,
    }),
    /** The email each lead sends to the firm (staff only). Field names reuse `labels`. */
    email: z.strictObject({
      ...help,
      subject: Text,
      intro: Text,
      form_label: Text,
      form_names: z.strictObject({ contact: Text, home: Text, callback: Text }),
      yes: Text,
      no: Text,
    }),
  }),
  analytics: z.strictObject({
    ...help,
    ga4_id: z.string(),
    /**
     * The site's own visit counter (docs/admin-v2-plan.md G). Read when the site is built,
     * so every page stays static; "off" renders no beacon and /v writes nothing.
     */
    visit_counter: z.enum(["off", "on"]),
  }),
  nav: z.array(NavItem),
  nav_button: z.strictObject({ label: Text, page: PageRef }),
  footer: z.strictObject({
    about: Text,
    quick_links: z.array(z.strictObject({ label: Text, page: PageRef })),
  }),
  cta_band: z.strictObject({ heading: Text, text: Text, button: Text }),
  /** Labels of the shared layout. `search_count_other` holds `{n}` for the number. */
  ui: z.strictObject({
    ...help,
    skip_link: Text,
    menu_open: Text,
    menu_close: Text,
    services_toggle: Text,
    search_open: Text,
    search_close: Text,
    search_label: Text,
    search_placeholder: Text,
    search_count_one: Text,
    search_count_other: Text,
    search_none: Text,
    search_error: Text,
    client_login: Text,
    admin_login: Text,
    bar_call: Text,
    bar_email: Text,
    bar_consult: Text,
    cta_call: Text,
    footer_services: Text,
    footer_quick_links: Text,
    footer_contact: Text,
    label_phone: Text,
    label_fax: Text,
    label_email: Text,
    label_hours: Text,
    directions: Text,
    copyright: Text,
    new_tab: Text,
    /** Accessible name of the breadcrumb trail on the service pages. */
    breadcrumb: Text,
    /** Heading of the links to the other services, before the FAQ of a service page. */
    other_services: Text,
    /** Booking section (/free-consultation). */
    booking_open: Text,
    booking_talk_now: Text,
    /** Accessible name of the booking calendar iframe. */
    booking_frame_title: Text,
    /** The Contact page map: summary of its closed <details>, and the iframe's name. */
    map_show: Text,
    map_frame_title: Text,
    social: z.strictObject({ facebook: Text, google: Text, instagram: Text, linkedin: Text }),
  }),
  /**
   * Industry groups. An item is a name, shown with its group's icon, or `{ name, icon }`
   * when that one industry needs its own icon (read both through `src/lib/content/industries.ts`).
   */
  industries: z
    .array(
      z.strictObject({
        group: Text,
        icon: Icon,
        items: z.array(z.union([Text, z.strictObject({ name: Text, icon: Icon })])).min(1),
      }),
    )
    .min(1),
  /** Legacy confirmation flag from the handoff checklist. Not used. */
  industries_to_confirm: z.string().optional(),
});

export type Site = z.infer<typeof SiteSchema>;
export type Page = z.infer<typeof PageSchema>;
export type Section = z.infer<typeof SectionSchema>;
export type SectionType = Section["type"];
export type Image = z.infer<typeof ImageSchema>;
