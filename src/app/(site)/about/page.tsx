import type { Metadata } from "next";
import { PageSections } from "@/components/sections/page-sections";
import { getPage, getSite } from "@/lib/content";
import { pageMetadata } from "@/lib/site/metadata";

/** About (`content/pages/about.json`): static, built once and served from the CDN. */
export function generateMetadata(): Metadata {
  return pageMetadata(getPage("about"), "/about", getSite());
}

export default function AboutPage() {
  return <PageSections page={getPage("about")} />;
}
