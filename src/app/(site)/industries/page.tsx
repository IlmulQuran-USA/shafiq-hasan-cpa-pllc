import type { Metadata } from "next";
import { PageSections } from "@/components/sections/page-sections";
import { getPage, getSite } from "@/lib/content";
import { pageMetadata } from "@/lib/site/metadata";

/** Industries (`content/pages/industries.json`): static, built once and served from the CDN. */
export function generateMetadata(): Metadata {
  return pageMetadata(getPage("industries"), "/industries", getSite());
}

export default function IndustriesPage() {
  return <PageSections page={getPage("industries")} />;
}
