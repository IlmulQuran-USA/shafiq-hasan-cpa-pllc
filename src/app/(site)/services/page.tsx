import type { Metadata } from "next";
import { PageSections } from "@/components/sections/page-sections";
import { getPage, getSite } from "@/lib/content";
import { pageMetadata } from "@/lib/site/metadata";

/**
 * Services (`content/pages/services.json`): static, built once and served from the CDN.
 * The banner shows the firm's credentials, as the service pages do (owner decision F25).
 */
export function generateMetadata(): Metadata {
  return pageMetadata(getPage("services"), "/services", getSite());
}

export default function ServicesPage() {
  return <PageSections page={getPage("services")} extras={{ bannerCredentials: true }} />;
}
