import type { Metadata } from "next";
import { PageSections } from "@/components/sections/page-sections";
import { getPage, getSite } from "@/lib/content";
import { pageMetadata } from "@/lib/site/metadata";

/** Thank You (noindex) (`content/pages/thank-you.json`): static, built once and served from the CDN. */
export function generateMetadata(): Metadata {
  return pageMetadata(getPage("thank-you"), "/thank-you", getSite());
}

export default function ThankYouPage() {
  return <PageSections page={getPage("thank-you")} />;
}
