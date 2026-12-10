import type { Metadata } from "next";
import type { ContentMode, GlobalContent, PreparedPage } from "@/lib/content/rules";
import { robotsMeta } from "./indexing";

/** The share image of every page (`src/app/opengraph-image.png`, 1200×630). */
function shareImage(site: GlobalContent) {
  return {
    url: "/opengraph-image.png",
    width: 1200,
    height: 630,
    alt: site.business.name,
  };
}

/**
 * Site-wide defaults of the root layout (docs/02-SITE-STRUCTURE.md "SEO"): the home
 * page's title and description as the fallback, the domain for absolute URLs, and the
 * robots value of the mode. Preview deployments are never indexed (docs/03-CONTENT.md).
 */
export function rootMetadata(site: GlobalContent, home: PreparedPage, mode: ContentMode): Metadata {
  return {
    metadataBase: new URL(site.site.domain),
    title: home.title,
    description: home.description,
    openGraph: {
      type: "website",
      siteName: site.business.name,
      locale: "en_US",
      title: home.title,
      description: home.description,
    },
    robots: robotsMeta(mode),
  };
}

/**
 * A page's own title and description, from its JSON (TODOs already stripped), with a
 * canonical URL and matching Open Graph and Twitter values (docs/02-SITE-STRUCTURE.md
 * "SEO").
 *
 * Next.js replaces the whole `openGraph` object of the root layout when a page sets
 * one, so the shared fields are repeated here, including the image: without it the
 * page loses the file-based `src/app/opengraph-image.png` (checked in the built HTML).
 * The Twitter card is set too rather than left to Next.js to derive.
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
      images: [shareImage(site)],
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.description,
      images: [shareImage(site)],
    },
    ...(page.noindex ? { robots: robotsMeta("production", true) } : {}),
  };
}
