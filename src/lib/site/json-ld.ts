import type { GlobalContent } from "@/lib/content/rules";
import type { PageKey } from "@/lib/content/schema";

/**
 * Facts of the business shown on only some pages. Everything else in the
 * `AccountingService` block (name, phone, fax, email, address, hours, social links)
 * is in the footer of every page. Google: "Don't mark up content that is not visible
 * to readers of the page", so a page's block holds only what that page shows
 * (tests/e2e/seo.spec.ts checks every value against the page's text).
 */
export type PageFact = "areaServed" | "founder";

/** The pages that show more than the footer: the states served, and the owner with his title. */
export const PAGE_FACTS: Partial<Record<PageKey, readonly PageFact[]>> = {
  index: ["areaServed", "founder"],
  about: ["founder"],
  contact: ["areaServed"],
};

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
const DAY_CODES = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const RULE =
  /^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?\s+([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * `business.hours_schema` ("Mo-Fr 09:00-17:00", several rules separated by commas or
 * semicolons) as schema.org `OpeningHoursSpecification`, the form Google documents
 * for local businesses. Null when a rule is not in that format: the caller then
 * keeps the plain `openingHours` text, which schema.org also accepts.
 */
export function openingHoursSpecification(hours: string) {
  const specs = [];
  for (const rule of hours.split(/\s*[,;]\s*/).filter(Boolean)) {
    const m = RULE.exec(rule.trim());
    if (!m) return null;
    const from = DAY_CODES.indexOf(m[1]);
    const to = m[2] ? DAY_CODES.indexOf(m[2]) : from;
    if (to < from) return null;
    specs.push({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: DAYS.slice(from, to + 1),
      opens: `${m[3]}:${m[4]}`,
      closes: `${m[5]}:${m[6]}`,
    });
  }
  return specs.length > 0 ? specs : null;
}

/**
 * schema.org `AccountingService` (docs/02-SITE-STRUCTURE.md "SEO"). Every value comes
 * from site.json; `sameAs` already leaves out TODO and NONE. `facts` adds what only
 * some pages show (PAGE_FACTS).
 */
export function accountingServiceJsonLd(site: GlobalContent, facts: readonly PageFact[] = []) {
  const b = site.business;
  // "Shafiq Hasan, CPA" → name "Shafiq Hasan", honorificSuffix "CPA".
  const [ownerName, ...suffix] = b.owner.split(",").map((s) => s.trim());
  const hours = openingHoursSpecification(b.hours_schema);
  return {
    "@context": "https://schema.org",
    "@type": "AccountingService",
    name: b.name,
    url: site.site.domain,
    telephone: b.phone_link,
    faxNumber: b.fax,
    email: b.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: b.street,
      addressLocality: b.city,
      addressRegion: b.state,
      postalCode: b.zip,
      addressCountry: b.country,
    },
    ...(hours ? { openingHoursSpecification: hours } : { openingHours: b.hours_schema }),
    ...(facts.includes("areaServed")
      ? {
          areaServed: b.states_served.map((name) => ({
            "@type": "State",
            name,
          })),
        }
      : {}),
    ...(facts.includes("founder")
      ? {
          founder: {
            "@type": "Person",
            name: ownerName,
            jobTitle: b.owner_title,
            ...(suffix.length > 0 ? { honorificSuffix: suffix.join(", ") } : {}),
          },
        }
      : {}),
    ...(site.sameAs.length > 0 ? { sameAs: site.sameAs } : {}),
  };
}

/** JSON for a <script type="application/ld+json">: `<` escaped so no tag can close the script. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** schema.org `BreadcrumbList` for a page's breadcrumb trail, with absolute URLs. */
export function breadcrumbJsonLd(site: GlobalContent, crumbs: readonly { label: string; href: string }[]) {
  const origin = site.site.domain.replace(/\/+$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: crumb.label,
      item: crumb.href === "/" ? origin : `${origin}${crumb.href}`,
    })),
  };
}
