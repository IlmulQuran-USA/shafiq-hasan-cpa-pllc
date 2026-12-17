import "server-only";
import type { ReactNode } from "react";
import { ContentText } from "@/components/preview/content-text";
import { Todo } from "@/components/preview/todo";
import { LeadForm, type LeadFormText } from "@/components/forms/lead-form";
import type { GlobalContent } from "@/lib/content";
import { ContentError } from "@/lib/content/rules";
import { formEnvProblems } from "@/lib/forms/launch-guard";
import { leadOptions } from "@/lib/forms/options";
import type { LeadErrorCode } from "@/lib/forms/schema";
import { pageHref } from "@/lib/site/routes";
import { cn } from "@/lib/utils";
import { ContactDetails } from "./contact-details";
import { SectionHeader } from "./section-header";
import { SectionImage, imageShown, isPersonPhoto } from "./section-image";
import type { SectionProps } from "./types";

/**
 * The lead form section (docs/02-SITE-STRUCTURE.md "Forms"): one form in three
 * variants, beside the firm's contact details (`with_details`, Contact page) or a
 * photo.
 *
 * - full (Contact): first and last name, company, email, phone, preferred contact,
 *   service, industry, message, how they heard about us, the reminders checkbox.
 * - short (Home): name, email, phone, service, preferred contact, message.
 * - callback (Free Consultation): name, phone, service, best time to call.
 *
 * This part stays a Server Component: it renders every text from content/site.json
 * and hands it to <LeadForm>, the client part that validates and sends (Phase 4).
 * The form's JavaScript therefore loads only on the three pages that show a form.
 *
 * On the Contact page the details come first in the document, so on phones the
 * address, hours and directions are not buried under the form (critique F2); on wide
 * screens the grid puts them in the right-hand column.
 */
export function ContactFormSection({ section, headingId, site, mode }: SectionProps<"contact_form">) {
  // Launch guard, second line (the content gate is the first): a production build
  // stops here when a form variable is missing or a Turnstile testing key is set.
  if (mode === "production") {
    const problems = formEnvProblems(process.env);
    if (problems.length > 0) throw new ContentError(`Lead forms are not ready for launch:\n${problems.join("\n")}`);
  }
  const id = (name: string) => `${headingId}-${name}`;
  const details = section.with_details === true;
  const photo = !details && imageShown(section.image, mode) ? section.image : undefined;
  const privacy = site.footer.quick_links.find((l) => l.page === "privacy");
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";

  const header = <SectionHeader heading={section.heading} intro={section.text} headingId={headingId} />;

  return (
    <div className={cn("contact-grid", (details || photo) && "contact-with-aside", details && "contact-details-first")}>
      {/* With the details: heading, details, then the form, so phones see the address,
          hours and directions before the long form (critique F2) and the headings stay
          in order (h2, then the details' h3). Wide screens put the details on the right. */}
      {details && <div className="contact-head">{header}</div>}
      {details && <ContactDetails site={site} headingId={id("details-title")} />}

      <div className="contact-copy">
        {!details && header}
        <LeadForm
          variant={section.variant}
          headingId={headingId}
          options={leadOptions(site)}
          servicePlaceholder={site.form.service_placeholder}
          placeholders={site.form.placeholders}
          text={formText(site, section.variant === "callback" ? site.form.request_call : site.form.send_message)}
          privacy={privacy ? { href: pageHref(privacy.page), label: <ContentText text={privacy.label} /> } : undefined}
          phoneHref={`tel:${site.business.phone_link}`}
          siteKey={siteKey}
          siteKeyNote={mode === "preview" && siteKey === "" ? <Todo>NEXT_PUBLIC_TURNSTILE_SITE_KEY not set</Todo> : undefined}
        />
      </div>

      {photo && (
        <SectionImage
          image={photo}
          ratio={isPersonPhoto(photo) ? "4/5" : "3/2"}
          placeholder={isPersonPhoto(photo) ? "person" : "illustration"}
          mode={mode}
          sizes="480px"
          className="contact-media reveal"
        />
      )}
    </div>
  );
}

/** Every text of the form, from content/site.json, rendered here on the server. */
function formText(site: GlobalContent, submit: string): LeadFormText {
  const f = site.form;
  const t = (text: string) => <ContentText text={text} />;
  const errors = Object.fromEntries(
    (Object.entries(f.errors) as [LeadErrorCode, string][]).map(([code, text]) => [code, t(text)]),
  ) as Record<LeadErrorCode, ReactNode>;
  return {
    name: t(f.name),
    first_name: t(f.first_name),
    last_name: t(f.last_name),
    company: t(f.company),
    email: t(f.email),
    phone: t(f.phone),
    preferred_contact: t(f.preferred_contact),
    service: t(f.service),
    industry: t(f.industry),
    message: t(f.message),
    heard_about: t(f.heard_about),
    reminders: t(f.reminders),
    best_time: t(f.best_time),
    consent: t(f.consent),
    submit: t(submit),
    sending: t(f.sending),
    error_summary: t(f.error_summary),
    verify_failed: t(f.verify_failed),
    send_failed: t(f.send_failed),
    call: t(site.ui.cta_call),
    errors,
  };
}
