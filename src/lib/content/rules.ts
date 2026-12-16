/**
 * The resolve / hide rules of `docs/03-CONTENT.md`, in one place.
 *
 * Both the page renderer (through `./index.ts`) and the content gate
 * (`scripts/check-content.ts`, through `./audit.ts`) use these functions, so the
 * gate can never pass content that the live site would render differently.
 *
 * Pure: no file system, no network, no environment variables. The caller passes
 * the mode and an `imageExists` function in a `RuleContext`.
 *
 * What a finding "blocks launch" means does not depend on the mode: it is true
 * when that item would be rendered on the live site. Production mode refuses
 * any blocking finding; preview mode shows it in yellow or blue.
 */
import { industryName, industryNames } from "./industries";
import type { Page, PageKey, Section, Site } from "./schema";

// ── Types ──────────────────────────────────────────────────────────────────

export const CONTENT_MODES = ["preview", "production"] as const;
export type ContentMode = (typeof CONTENT_MODES)[number];

export class ContentError extends Error {
  override name = "ContentError";
}

export interface RuleContext {
  mode: ContentMode;
  site: Site;
  /** `file` is relative to `public/images/`, e.g. `photos/shafiq-hasan-cpa.jpg`. */
  imageExists: (file: string) => boolean;
}

export type FindingKind = "todo" | "review" | "image";

export interface Finding {
  kind: FindingKind;
  /** Page key, or `global` for parts shown on every page. */
  page: PageKey | "global";
  /** Human-readable location, e.g. `hero "Trusted CPA for…"`. */
  where: string;
  /** JSON path inside the file, e.g. `sections[0].trust[0]`. */
  path: string;
  /** The TODO text, the review reason, or the image file. */
  detail: string;
  /** True when the live site would render it, so production mode must refuse it. */
  blocksLaunch: boolean;
  image?: { ref: string; alt: string; required: boolean };
}

export type Segment = { kind: "text" | "todo"; value: string };

// ── Markers ────────────────────────────────────────────────────────────────

/** The TODO pattern from `docs/03-CONTENT.md`. Group 1 is what is needed. */
export const TODO_PATTERN = /\{\{\s*TODO\s*:\s*(.*?)\s*\}\}/;
const todoGlobal = () => new RegExp(TODO_PATTERN.source, "g");

/** `{{business.phone}}`: a dotted path into `site.json`. */
const VAR_SOURCE = String.raw`\{\{\s*([A-Za-z_]\w*(?:\.\w+)+)\s*\}\}`;
const VAR_TEST = new RegExp(VAR_SOURCE);
export const MAX_VAR_DEPTH = 5;

/** The firm does not have this thing: render nothing for it. */
export const NONE = "NONE";
export const isNone = (value: unknown): boolean => value === NONE;

export const hasTodo = (text: string): boolean => TODO_PATTERN.test(text);

export const todoTexts = (text: string): string[] =>
  [...text.matchAll(todoGlobal())].map((m) => m[1]);

/** Splits text into plain parts and TODO parts, for the yellow preview markers. */
export function splitTodos(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(todoGlobal())) {
    const at = m.index ?? 0;
    if (at > last) out.push({ kind: "text", value: text.slice(last, at) });
    out.push({ kind: "todo", value: m[1] });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", value: text.slice(last) });
  return out;
}

/** Removes TODO markers and tidies the spaces left behind. */
export const stripTodos = (text: string): string =>
  text.replace(todoGlobal(), "").replace(/\s{2,}/g, " ").trim();

export function parseContentMode(value: string | undefined): ContentMode {
  if (value === undefined || value === "") return "preview";
  if ((CONTENT_MODES as readonly string[]).includes(value)) return value as ContentMode;
  throw new ContentError(`CONTENT_MODE must be "preview" or "production", got "${value}".`);
}

// ── Variables ──────────────────────────────────────────────────────────────

function lookup(site: Site, path: string): string {
  let node: unknown = site;
  for (const part of path.split(".")) {
    if (node === null || typeof node !== "object" || !Object.hasOwn(node, part)) {
      throw new ContentError(`Unknown variable {{${path}}}: no such value in site.json.`);
    }
    node = (node as Record<string, unknown>)[part];
  }
  if (typeof node !== "string") {
    throw new ContentError(`Variable {{${path}}} is not a text value in site.json.`);
  }
  return node;
}

/**
 * Replaces `{{path}}` variables with values from `site.json`, repeatedly (a value
 * may contain another variable), at most `MAX_VAR_DEPTH` levels. TODO markers
 * are left in place. Unknown paths and malformed markers throw in both modes.
 */
export function resolveVars(input: string, site: Site): string {
  let out = input;
  for (let level = 0; level < MAX_VAR_DEPTH && VAR_TEST.test(out); level++) {
    // A value that ends in a full stop ("… P.L.L.C.") followed by one in the text
    // ("{{business.name}}. All rights reserved.") gives one full stop, not two.
    out = out.replace(new RegExp(VAR_SOURCE, "g"), (match: string, path: string, at: number, all: string) => {
      const value = lookup(site, path);
      return value.endsWith(".") && all[at + match.length] === "." ? value.slice(0, -1) : value;
    });
  }
  if (VAR_TEST.test(out)) {
    throw new ContentError(
      `Variables nested deeper than ${MAX_VAR_DEPTH} levels in "${input}".`,
    );
  }
  const rest = out.replace(todoGlobal(), "");
  if (rest.includes("{{") || rest.includes("}}")) {
    throw new ContentError(`Malformed marker in "${input}". Use {{path.to.value}} or {{TODO: …}}.`);
  }
  return out;
}

// ── Field kinds ────────────────────────────────────────────────────────────

/**
 * Keys whose strings are links or attributes, not visible text. A TODO in one of
 * them becomes an empty value in preview (never a yellow marker inside a URL).
 * Every other string key is visible text.
 */
export const ATTRIBUTE_KEYS: ReadonlySet<string> = new Set([
  "page",
  "href",
  "url",
  "file",
  "alt",
  "ref",
  "icon",
  "style",
  "action",
  "variant",
  "type",
  "review",
  "phone_link",
  "map_link",
  "hours_schema",
  "domain",
  "language",
  "client_portal",
]);

/** A page's `title` or `description`: TODO markers are stripped in both modes. */
export function resolveMeta(text: string, site: Site): string {
  return stripTodos(resolveVars(text, site));
}

// ── Resolved types ─────────────────────────────────────────────────────────

/** Content after resolving: same shape, and every image knows whether its file exists. */
export type Resolved<T> = T extends string | number | boolean | null | undefined
  ? T
  : T extends readonly unknown[]
    ? { [K in keyof T]: Resolved<T[K]> }
    : T extends { file: string; alt: string }
      ? T & { exists: boolean }
      : { [K in keyof T]: Resolved<T[K]> };

/** Section fields that come from `site.json` rather than the page file. */
type WithDerived<S> = S extends { type: "booking" }
  ? S & { url: string }
  : S extends { type: "states" }
    ? S & { states: string[] }
    : S extends { type: "icon_grid" }
      ? S & { industries: Site["industries"] }
      : S;

export type PreparedSection = WithDerived<Resolved<Section>>;

export interface PreparedSectionResult {
  section: PreparedSection;
  /** Rendered in this mode. */
  visible: boolean;
  /** `hide_if_todo` section that still has TODOs: shown in preview, hidden live. */
  hiddenOnLive: boolean;
  /** The review reason while the firm has not approved the section; null otherwise. */
  needsReview: string | null;
  findings: Finding[];
}

export interface PreparedPage {
  key: PageKey;
  title: string;
  description: string;
  noindex: boolean;
  noCta: boolean;
  sections: Omit<PreparedSectionResult, "findings">[];
  findings: Finding[];
}

export interface SocialLink {
  name: "facebook" | "google" | "instagram" | "linkedin";
  url: string;
}

/** The `site.json` values the shared layout (top bar, header, footer, CTA band, schema) may use. */
export interface GlobalContent {
  business: Pick<
    Site["business"],
    | "name"
    | "name_display"
    | "tagline"
    | "owner"
    | "owner_title"
    | "phone"
    | "phone_link"
    | "booking_phone"
    | "booking_phone_link"
    | "fax"
    | "email"
    | "street"
    | "city"
    | "state"
    | "zip"
    | "country"
    | "hours"
    | "hours_schema"
    | "states_served"
    | "map_link"
    | "license_line"
    | "credentials"
  >;
  site: Pick<Site["site"], "domain" | "language" | "copyright_year">;
  links: Pick<Site["links"], "client_portal">;
  /** Real social profile URLs only (TODO and NONE are left out). */
  social: SocialLink[];
  /** The JSON-LD `sameAs` list: the URLs of `social`, so each is also a link on the page. */
  sameAs: string[];
  /**
   * The Contact page map's embed address, or null while it is a TODO or NONE. The map
   * is optional (owner decision, 2026-12-08): left out in both modes, never a launch blocker.
   */
  mapEmbedUrl: string | null;
  nav: Site["nav"];
  nav_button: Site["nav_button"];
  footer: Site["footer"];
  cta_band: Site["cta_band"];
  ui: Omit<Site["ui"], "_help">;
  /** Labels of the lead forms, with the example text of their empty fields. */
  form: Omit<Site["forms"]["labels"], "_help" | "placeholders"> & {
    placeholders: Omit<Site["forms"]["labels"]["placeholders"], "_help">;
  };
  /** The lead email sent to the firm (server only: `src/lib/forms/email.ts`). */
  formEmail: Omit<Site["forms"]["email"], "_help">;
  industries: Site["industries"];
}

export interface PreparedGlobal {
  value: GlobalContent;
  findings: Finding[];
}

// ── Walker ─────────────────────────────────────────────────────────────────

interface WalkState {
  ctx: RuleContext;
  page: PageKey | "global";
  where: string;
  /** False inside a part the live site does not render (hidden section or optional item). */
  live: boolean;
  findings: Finding[];
}

const DROP = Symbol("drop");

const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const isImage = (v: Record<string, unknown>): boolean =>
  typeof v.file === "string" && typeof v.alt === "string";

/** True when any string inside `value` holds a TODO once variables are resolved. */
export function containsTodo(value: unknown, site: Site): boolean {
  if (typeof value === "string") return hasTodo(resolveVars(value, site));
  if (Array.isArray(value)) return value.some((v) => containsTodo(v, site));
  if (isRecord(value)) return Object.values(value).some((v) => containsTodo(v, site));
  return false;
}

function walk(value: unknown, key: string, path: string, st: WalkState): unknown {
  if (typeof value === "string") {
    const text = resolveVars(value, st.ctx.site);
    const todos = todoTexts(text);
    for (const detail of todos) {
      st.findings.push({ kind: "todo", page: st.page, where: st.where, path, detail, blocksLaunch: st.live });
    }
    if (ATTRIBUTE_KEYS.has(key)) return todos.length > 0 || isNone(text) ? "" : text;
    return text;
  }

  if (Array.isArray(value)) {
    const out: unknown[] = [];
    value.forEach((item, i) => {
      const r = walk(item, key, `${path}[${i}]`, st);
      if (r !== DROP) out.push(r);
    });
    return out;
  }

  if (isRecord(value)) {
    // An `optional` item is hidden on the live site while it holds a TODO.
    let itemState = st;
    if (value.optional === true && containsTodo(value, st.ctx.site)) {
      itemState = { ...st, live: false };
    }

    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = walk(v, k, path ? `${path}.${k}` : k, itemState);
    }

    if (isImage(value)) {
      const file = out.file as string;
      const exists = file !== "" && st.ctx.imageExists(file);
      out.exists = exists;
      if (!exists) {
        const required = value.required === true;
        st.findings.push({
          kind: "image",
          page: st.page,
          where: st.where,
          path,
          detail: value.file as string,
          blocksLaunch: required && itemState.live,
          image: { ref: String(value.ref ?? ""), alt: out.alt as string, required },
        });
      }
    }

    if (itemState !== st && st.ctx.mode === "production") return DROP;
    return out;
  }

  return value;
}

// ── Sections and pages ─────────────────────────────────────────────────────

/** Adds the section fields that come from `site.json`, so they pass through the same rules. */
function withDerived(section: Section, site: Site): Record<string, unknown> {
  switch (section.type) {
    case "booking":
      // "NONE": the firm has no booking page (Q26, 2026-12-13), so no page may show the section.
      if (isNone(site.links.booking_url)) {
        throw new ContentError(
          'A booking section needs links.booking_url, and it is "NONE". Remove the section or add the link.',
        );
      }
      return { ...section, url: "{{links.booking_url}}" };
    case "states":
      return { ...section, states: site.business.states_served };
    case "icon_grid": {
      const only = section.only ? new Set(section.only) : null;
      if (only) {
        // A name that is not in site.json would otherwise vanish without a trace.
        const known = new Set(industryNames(site.industries));
        const unknown = [...only].filter((name) => !known.has(name));
        if (unknown.length > 0) {
          throw new ContentError(
            `icon_grid "only" names industries that are not in site.json → industries: ${unknown
              .map((n) => `"${n}"`)
              .join(", ")}. Use the exact names from site.json.`,
          );
        }
      }
      const industries = site.industries
        .map((g) => ({ ...g, items: only ? g.items.filter((i) => only.has(industryName(i))) : g.items }))
        .filter((g) => g.items.length > 0);
      return { ...section, industries };
    }
    default:
      return section;
  }
}

function sectionLabel(section: Section, site: Site): string {
  const heading = "heading" in section && section.heading ? section.heading : "";
  if (!heading) return section.type;
  let text = resolveMeta(heading, site);
  if (text.length > 60) text = `${text.slice(0, 57)}…`;
  return text ? `${section.type} "${text}"` : section.type;
}

export function prepareSection(
  section: Section,
  index: number,
  page: PageKey,
  ctx: RuleContext,
): PreparedSectionResult {
  const source = withDerived(section, ctx.site);
  const hiddenOnLive = section.hide_if_todo === true && containsTodo(source, ctx.site);
  const where = sectionLabel(section, ctx.site);
  const st: WalkState = { ctx, page, where, live: !hiddenOnLive, findings: [] };

  const resolved = walk(source, "", `sections[${index}]`, st) as PreparedSection;

  let needsReview: string | null = null;
  if (section.review && section.reviewed !== true) {
    needsReview = section.review;
    st.findings.push({
      kind: "review",
      page,
      where,
      path: `sections[${index}]`,
      detail: section.review,
      blocksLaunch: !hiddenOnLive,
    });
  }

  return {
    section: resolved,
    visible: ctx.mode === "preview" || !hiddenOnLive,
    hiddenOnLive,
    needsReview,
    findings: st.findings,
  };
}

export function preparePage(key: PageKey, page: Page, ctx: RuleContext): PreparedPage {
  const findings: Finding[] = [];
  for (const field of ["title", "description"] as const) {
    const text = resolveVars(page[field], ctx.site);
    for (const detail of todoTexts(text)) {
      // Stripped in both modes, so never a launch blocker.
      findings.push({ kind: "todo", page: key, where: field, path: field, detail, blocksLaunch: false });
    }
  }

  const sections: PreparedPage["sections"] = [];
  page.sections.forEach((section, i) => {
    const { findings: f, ...rest } = prepareSection(section, i, key, ctx);
    findings.push(...f);
    if (rest.visible) sections.push(rest);
  });

  return {
    key,
    title: resolveMeta(page.title, ctx.site),
    description: resolveMeta(page.description, ctx.site),
    noindex: page.noindex === true,
    noCta: page.no_cta === true,
    sections,
    findings,
  };
}

// ── Global parts (every page) ──────────────────────────────────────────────

/**
 * The firm's profiles, in the order shown (top bar, footer). "google" is the Google
 * Business Profile (`links.google_profile`, D30): a visible link, so it may also be in
 * the JSON-LD `sameAs`, where every URL must be a link on the page (tests/e2e/seo.spec.ts).
 */
const SOCIAL: SocialLink["name"][] = ["facebook", "google", "instagram", "linkedin"];
const SOCIAL_KEY: Record<SocialLink["name"], keyof Site["links"]> = {
  facebook: "facebook",
  google: "google_profile",
  instagram: "instagram",
  linkedin: "linkedin",
};

const withoutHelp = <T extends { _help?: string }>({ _help, ...rest }: T): Omit<T, "_help"> => {
  void _help;
  return rest;
};

export function prepareGlobal(site: Site, ctx: RuleContext): PreparedGlobal {
  const b = site.business;
  const source = {
    business: {
      name: b.name,
      name_display: b.name_display,
      tagline: b.tagline,
      owner: b.owner,
      owner_title: b.owner_title,
      phone: b.phone,
      phone_link: b.phone_link,
      booking_phone: b.booking_phone,
      booking_phone_link: b.booking_phone_link,
      fax: b.fax,
      email: b.email,
      street: b.street,
      city: b.city,
      state: b.state,
      zip: b.zip,
      country: b.country,
      hours: b.hours,
      hours_schema: b.hours_schema,
      states_served: b.states_served,
      map_link: b.map_link,
      // "NONE": the firm shows no license line (Q4, 2026-12-13): an empty line renders nothing.
      license_line: isNone(b.license_line) ? "" : b.license_line,
      credentials: b.credentials,
    },
    site: { domain: site.site.domain, language: site.site.language, copyright_year: site.site.copyright_year },
    links: { client_portal: site.links.client_portal },
    nav: site.nav,
    nav_button: site.nav_button,
    footer: site.footer,
    cta_band: site.cta_band,
    ui: withoutHelp(site.ui),
    form: { ...withoutHelp(site.forms.labels), placeholders: withoutHelp(site.forms.labels.placeholders) },
    formEmail: withoutHelp(site.forms.email),
    industries: site.industries,
  };

  const st: WalkState = { ctx, page: "global", where: "every page", live: true, findings: [] };
  const resolved = walk(source, "", "", st) as Omit<GlobalContent, "social" | "sameAs" | "mapEmbedUrl">;

  // Social links and profile URLs: a TODO or NONE renders nothing (not a launch blocker).
  const profile = (name: keyof Site["links"], where: string): string | null => {
    const value = resolveVars(site.links[name], site);
    if (isNone(value)) return null;
    if (hasTodo(value)) {
      for (const detail of todoTexts(value)) {
        st.findings.push({ kind: "todo", page: "global", where, path: `links.${name}`, detail, blocksLaunch: false });
      }
      return null;
    }
    return value;
  };

  const social: SocialLink[] = [];
  for (const name of SOCIAL) {
    const url = profile(SOCIAL_KEY[name], "social links (top bar, footer)");
    if (url) social.push({ name, url });
  }
  // Every profile in the structured data is also a visible link (the social links above).
  const sameAs = social.map((s) => s.url);
  const mapEmbedUrl = profile("map_embed_url", "map (Contact page)");

  // Where leads are sent: not shown, but the site cannot launch without it.
  const notify = resolveVars(site.forms.notify_email, site);
  for (const detail of todoTexts(notify)) {
    st.findings.push({
      kind: "todo",
      page: "global",
      where: "lead notifications",
      path: "forms.notify_email",
      detail,
      blocksLaunch: true,
    });
  }

  return { value: { ...resolved, social, sameAs, mapEmbedUrl }, findings: st.findings };
}

/** Throws in production mode if anything the live site would render is unfinished. */
export function assertLaunchable(mode: ContentMode, findings: Finding[], label: string): void {
  if (mode !== "production") return;
  const blocking = findings.filter((f) => f.blocksLaunch);
  if (blocking.length === 0) return;
  const lines = blocking.map((f) => `  - [${f.kind}] ${f.where}: ${f.detail}`);
  throw new ContentError(
    `${label} is not ready for production (run npm run content:check):\n${lines.join("\n")}`,
  );
}
