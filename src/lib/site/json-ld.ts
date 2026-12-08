import type { GlobalContent } from "@/lib/content/rules";

/**
 * schema.org `AccountingService` for the root layout (docs/02-SITE-STRUCTURE.md "SEO").
 * Every value comes from site.json; `sameAs` already leaves out TODO and NONE.
 */
export function accountingServiceJsonLd(site: GlobalContent) {
  const b = site.business;
  // "Shafiq Hasan, CPA" → name "Shafiq Hasan", honorificSuffix "CPA".
  const [ownerName, ...suffix] = b.owner.split(",").map((s) => s.trim());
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
    openingHours: b.hours_schema,
    areaServed: b.states_served.map((name) => ({ "@type": "State", name })),
    founder: {
      "@type": "Person",
      name: ownerName,
      jobTitle: b.owner_title,
      ...(suffix.length > 0 ? { honorificSuffix: suffix.join(", ") } : {}),
    },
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
