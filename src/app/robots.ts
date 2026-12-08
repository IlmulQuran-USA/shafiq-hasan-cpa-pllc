import type { MetadataRoute } from "next";
import { getContentMode, getSite } from "@/lib/content";

/**
 * /robots.txt (docs/03-CONTENT.md "Two modes"; docs/02-SITE-STRUCTURE.md "SEO"):
 * - production: indexing allowed, except /admin, with the sitemap's address;
 * - preview (every deployment until launch day): everything disallowed.
 * Static: built once, no request data.
 */
export default function robots(): MetadataRoute.Robots {
  if (getContentMode() !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  const domain = getSite().site.domain.replace(/\/+$/, "");
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/admin" },
    sitemap: `${domain}/sitemap.xml`,
  };
}
