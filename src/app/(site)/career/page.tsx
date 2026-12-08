import type { Metadata } from "next";
import { PageSections } from "@/components/sections/page-sections";
import { getPage, getSite } from "@/lib/content";
import { pageMetadata } from "@/lib/site/metadata";

/** Career (`content/pages/career.json`): static, built once and served from the CDN. */
export function generateMetadata(): Metadata {
  return pageMetadata(getPage("career"), "/career", getSite());
}

export default function CareerPage() {
  return <PageSections page={getPage("career")} />;
}
