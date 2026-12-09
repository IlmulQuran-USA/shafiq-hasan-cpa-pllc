import type { Metadata } from "next";
import { ContactFormSection } from "@/components/sections/contact-form-section";
import { PageSections } from "@/components/sections/page-sections";
import { getPage, getSite } from "@/lib/content";
import { pageMetadata } from "@/lib/site/metadata";

/** Contact (`content/pages/contact.json`): static, built once and served from the CDN. */
export function generateMetadata(): Metadata {
  return pageMetadata(getPage("contact"), "/contact", getSite());
}

export default function ContactPage() {
  return <PageSections page={getPage("contact")} extras={{ contactForm: ContactFormSection }} />;
}
