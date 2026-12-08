import type { Metadata } from "next";
import type { GlobalContent, PreparedPage } from "@/lib/content";

/**
 * A page's own title and description, from its JSON (TODOs already stripped), with a
 * canonical URL and matching Open Graph values (docs/02-SITE-STRUCTURE.md "SEO").
 *
 * Next.js replaces the whole `openGraph` object of the root layout when a page sets
 * one, so the shared fields are repeated here, including the image: without it the
 * page loses the file-based `src/app/opengraph-image.png` (checked in the built HTML).
 * Indexing (`robots`) stays with the root layout, except for a page marked `noindex`
 * in its JSON (Thank You), which is never indexed, in either mode.
 */
export function pageMetadata(page: PreparedPage, path: string, site: GlobalContent): Metadata {
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: site.business.name,
      locale: "en_US",
      url: path,
      title: page.title,
      description: page.description,
      images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: site.business.name }],
    },
    ...(page.noindex ? { robots: { index: false, follow: false } } : {}),
  };
}
