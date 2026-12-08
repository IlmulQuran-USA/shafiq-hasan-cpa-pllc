import type { Metadata } from "next";
import { PageSections } from "@/components/sections/page-sections";
import { getPage, getSite } from "@/lib/content";
import { pageMetadata } from "@/lib/site/metadata";

/** Privacy Policy (`content/pages/privacy.json`): static, built once and served from the CDN. */
export function generateMetadata(): Metadata {
  return pageMetadata(getPage("privacy"), "/privacy", getSite());
}

export default function PrivacyPage() {
  return <PageSections page={getPage("privacy")} />;
}
