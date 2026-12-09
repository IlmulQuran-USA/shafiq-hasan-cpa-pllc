import type { Metadata } from "next";
import { ContactFormSection } from "@/components/sections/contact-form-section";
import { PageSections } from "@/components/sections/page-sections";
import { getPage, getSite } from "@/lib/content";
import { pageMetadata } from "@/lib/site/metadata";

/**
 * Free Consultation (`content/pages/free-consultation.json`): static, built once and
 * served from the CDN. The banner shows the firm's credentials, so the page where a
 * visitor decides carries a trust signal on its first screen (critique F1).
 */
export function generateMetadata(): Metadata {
  return pageMetadata(getPage("free-consultation"), "/free-consultation", getSite());
}

export default function FreeConsultationPage() {
  return (
    <PageSections
      page={getPage("free-consultation")}
      extras={{ bannerCredentials: true, contactForm: ContactFormSection }}
    />
  );
}
