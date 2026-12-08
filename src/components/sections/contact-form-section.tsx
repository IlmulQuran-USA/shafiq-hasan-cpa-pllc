import type { ReactNode } from "react";
import Link from "next/link";
import type { GlobalContent } from "@/lib/content";
import { ContentError } from "@/lib/content/rules";
import { ContentText } from "@/components/preview/content-text";
import { Todo } from "@/components/preview/todo";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { FIELD_LIMITS, FORM_NAMES } from "@/lib/forms/limits";
import { pageHref } from "@/lib/site/routes";
import { cn } from "@/lib/utils";
import { ContactDetails } from "./contact-details";
import { SectionHeader } from "./section-header";
import { SectionImage, imageShown, isPersonPhoto } from "./section-image";
import type { SectionProps } from "./types";

type Labels = GlobalContent["form"];
type Variant = SectionProps<"contact_form">["section"]["variant"];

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
 * Every variant: the hidden form name, the honeypot `website`, the consent line with
 * a link to the Privacy Policy, and the send button.
 *
 * Sending arrives in Phase 4 (Server Action, Turnstile, fill-time check). Until then:
 * - the send button is disabled, which also stops Enter from submitting, so nothing
 *   is sent anywhere and nothing reaches the address bar; `method="post"` is a second
 *   guard so field values could never end up in a URL;
 * - preview mode shows a yellow marker beside the button;
 * - a production build fails here, so a form that cannot send never goes live.
 */
export function ContactFormSection({ section, headingId, site, mode }: SectionProps<"contact_form">) {
  if (mode === "production") {
    throw new ContentError(
      "The lead form cannot send yet (Phase 4: Server Action, Turnstile, Resend). A production build is refused until it can.",
    );
  }

  const f = site.form;
  const id = (name: string) => `${headingId}-${name}`;
  const details = section.with_details === true;
  const photo = !details && imageShown(section.image, mode) ? section.image : undefined;
  const privacy = site.footer.quick_links.find((l) => l.page === "privacy");

  return (
    <div className={cn("contact-grid", (details || photo) && "contact-with-aside")}>
      <div className="contact-copy">
        <SectionHeader heading={section.heading} intro={section.text} headingId={headingId} />

        <form method="post" aria-labelledby={headingId} className="lead-form reveal">
          <input type="hidden" name="form" value={FORM_NAMES[section.variant]} />
          {/* Honeypot (CLAUDE.md §5): people never see it; a bot that fills it is refused. */}
          <div hidden>
            <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" aria-hidden="true" />
          </div>

          <Fields variant={section.variant} f={f} site={site} id={id} />

          <div className="lead-form-consent">
            <p>
              <ContentText text={f.consent} />
            </p>
            {privacy && (
              <p>
                <Link href={pageHref(privacy.page)} className="lead-form-privacy">
                  <ContentText text={privacy.label} />
                </Link>
              </p>
            )}
          </div>

          <div className="lead-form-submit">
            <Button type="submit" disabled>
              <ContentText text={section.variant === "callback" ? f.request_call : f.send_message} />
            </Button>
            {mode === "preview" && <Todo>Sending is connected in Phase 4</Todo>}
          </div>
        </form>
      </div>

      {details && <ContactDetails site={site} headingId={id("details-title")} />}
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

/** The fields of one variant, in the order of docs/02-SITE-STRUCTURE.md "Forms". */
function Fields({
  variant,
  f,
  site,
  id,
}: {
  variant: Variant;
  f: Labels;
  site: GlobalContent;
  id: (name: string) => string;
}) {
  const name = (
    <Field id={id("name")} label={<ContentText text={f.name} />} required>
      {(p) => <Input {...p} name="name" autoComplete="name" maxLength={FIELD_LIMITS.name} />}
    </Field>
  );
  const email = (
    <Field id={id("email")} label={<ContentText text={f.email} />} required>
      {(p) => (
        <Input
          {...p}
          type="email"
          name="email"
          autoComplete="email"
          spellCheck={false}
          maxLength={FIELD_LIMITS.email}
        />
      )}
    </Field>
  );
  const phone = (
    <Field id={id("phone")} label={<ContentText text={f.phone} />} required>
      {(p) => (
        <Input {...p} type="tel" name="phone" autoComplete="tel" inputMode="tel" maxLength={FIELD_LIMITS.phone} />
      )}
    </Field>
  );
  const service = (
    <Field id={id("service")} label={<ContentText text={f.service} />} required>
      {(p) => (
        <NativeSelect {...p} name="service" defaultValue="">
          <option value="">{f.service_placeholder}</option>
          <Options values={f.service_options} />
        </NativeSelect>
      )}
    </Field>
  );
  const preferred = (
    <fieldset className="radio-group">
      <legend className="field-label">
        <ContentText text={f.preferred_contact} />
        <span aria-hidden="true" className="field-required">
          *
        </span>
      </legend>
      <div className="radio-options">
        {f.preferred_contact_options.map((option) => (
          <label key={option} className="radio-row">
            <input type="radio" name="preferred_contact" value={option} required className="radio" />
            <span>
              <ContentText text={option} />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
  const message = (
    <Field id={id("message")} label={<ContentText text={f.message} />}>
      {(p) => <Textarea {...p} name="message" maxLength={FIELD_LIMITS.message} />}
    </Field>
  );

  if (variant === "short") {
    return (
      <>
        {name}
        <Pair>
          {email}
          {phone}
        </Pair>
        {service}
        {preferred}
        {message}
      </>
    );
  }

  if (variant === "callback") {
    return (
      <>
        {name}
        {phone}
        {service}
        <Field id={id("best_time")} label={<ContentText text={f.best_time} />}>
          {(p) => (
            <NativeSelect {...p} name="best_time" defaultValue={f.best_time_options[0]}>
              <Options values={f.best_time_options} />
            </NativeSelect>
          )}
        </Field>
      </>
    );
  }

  // full: industries A–Z between "Individual / Family" and "Other" (docs/02 "Forms")
  const industries = site.industries.flatMap((g) => g.items).sort((a, b) => a.localeCompare(b, "en"));
  return (
    <>
      <Pair>
        <Field id={id("first_name")} label={<ContentText text={f.first_name} />} required>
          {(p) => <Input {...p} name="first_name" autoComplete="given-name" maxLength={FIELD_LIMITS.name} />}
        </Field>
        <Field id={id("last_name")} label={<ContentText text={f.last_name} />} required>
          {(p) => <Input {...p} name="last_name" autoComplete="family-name" maxLength={FIELD_LIMITS.name} />}
        </Field>
      </Pair>
      <Field id={id("company")} label={<ContentText text={f.company} />}>
        {(p) => <Input {...p} name="company" autoComplete="organization" maxLength={FIELD_LIMITS.company} />}
      </Field>
      <Pair>
        {email}
        {phone}
      </Pair>
      {preferred}
      {service}
      <Field id={id("industry")} label={<ContentText text={f.industry} />}>
        {(p) => (
          <NativeSelect {...p} name="industry" defaultValue="">
            <option value="" />
            <Options values={[f.industry_first, ...industries, f.industry_last]} />
          </NativeSelect>
        )}
      </Field>
      {message}
      <Field id={id("heard_about")} label={<ContentText text={f.heard_about} />}>
        {(p) => (
          <NativeSelect {...p} name="heard_about" defaultValue="">
            <option value="" />
            <Options values={f.heard_about_options} />
          </NativeSelect>
        )}
      </Field>
      <Checkbox name="reminders" value="yes" label={<ContentText text={f.reminders} />} />
    </>
  );
}

function Pair({ children }: { children: ReactNode }) {
  return <div className="lead-form-pair">{children}</div>;
}

function Options({ values }: { values: readonly string[] }) {
  return values.map((value) => (
    <option key={value} value={value}>
      {value}
    </option>
  ));
}
