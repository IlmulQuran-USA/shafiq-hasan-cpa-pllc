import type { Metadata } from "next";
import { PageSections } from "@/components/sections/page-sections";
import { getPage, getSite } from "@/lib/content";
import { pageMetadata } from "@/lib/site/metadata";

/** Disclaimer (`content/pages/disclaimer.json`): static, built once and served from the CDN. */
export function generateMetadata(): Metadata {
  return pageMetadata(getPage("disclaimer"), "/disclaimer", getSite());
}

export default function DisclaimerPage() {
  return <PageSections page={getPage("disclaimer")} />;
}
