import type { Metadata } from "next";
import { ContactFormSection } from "@/components/sections/contact-form-section";
import { PageSections } from "@/components/sections/page-sections";
import { getPage, getSite } from "@/lib/content";
import { pageMetadata } from "@/lib/site/metadata";

/** Home (`content/pages/index.json`): static, built once and served from the CDN. */
export function generateMetadata(): Metadata {
  return pageMetadata(getPage("index"), "/", getSite());
}

export default function HomePage() {
  return <PageSections page={getPage("index")} extras={{ contactForm: ContactFormSection }} />;
}
