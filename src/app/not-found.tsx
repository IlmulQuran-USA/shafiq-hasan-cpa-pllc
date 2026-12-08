import type { Metadata } from "next";
import { SiteChrome } from "@/components/layout/site-chrome";
import { PageSections } from "@/components/sections/page-sections";
import { getPage, getSite } from "@/lib/content";
import { pageMetadata } from "@/lib/site/metadata";

/**
 * The 404 page (`content/pages/404.json`) for every unknown address, with the full
 * site header and footer (owner decision, 2026-12-08). It renders outside the
 * `(site)` layout, so it wraps itself in the same <SiteChrome />. Static: built once,
 * no request data; Next.js sends it with a 404 status and adds `noindex`.
 */
export function generateMetadata(): Metadata {
  const page = getPage("404");
  const { title, description } = pageMetadata(page, "/404", getSite());
  return { title, description, robots: { index: false, follow: false } };
}

export default function NotFound() {
  return (
    <SiteChrome>
      <PageSections page={getPage("404")} />
    </SiteChrome>
  );
}
