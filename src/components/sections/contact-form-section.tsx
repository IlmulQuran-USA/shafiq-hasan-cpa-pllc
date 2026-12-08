import { ContentError } from "@/lib/content/rules";
import { ContentText } from "@/components/preview/content-text";
import { Todo } from "@/components/preview/todo";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { FIELD_LIMITS, FORM_NAMES } from "@/lib/forms/limits";
import { SectionHeader } from "./section-header";
import { SectionImage } from "./section-image";
import type { SectionProps } from "./types";

/**
 * The lead form section (docs/02-SITE-STRUCTURE.md "Forms").
 *
 * Phase 3a: the layout and fields of the short variant (Home) only. Sending arrives
 * in Phase 4 (Server Action, Turnstile, fill-time check). Until then:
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
  if (section.variant !== "short") {
    throw new ContentError(
      `contact_form variant "${section.variant}" is built in Phase 3b; Phase 3a has the short (Home) form only.`,
    );
  }

  const f = site.form;
  const id = (name: string) => `${headingId}-${name}`;

  return (
    <div className="contact-grid">
      <div className="contact-copy">
        <SectionHeader heading={section.heading} intro={section.text} headingId={headingId} />

        <form method="post" aria-labelledby={headingId} className="lead-form reveal">
          <input type="hidden" name="form" value={FORM_NAMES.short} />
          {/* Honeypot (CLAUDE.md §5): people never see it; a bot that fills it is refused. */}
          <div hidden>
            <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" aria-hidden="true" />
          </div>

          <Field id={id("name")} label={<ContentText text={f.name} />} required>
            {(p) => <Input {...p} name="name" autoComplete="name" maxLength={FIELD_LIMITS.name} />}
          </Field>

          <div className="lead-form-pair">
            <Field id={id("email")} label={<ContentText text={f.email} />} required>
              {(p) => (
                <Input {...p} type="email" name="email" autoComplete="email" maxLength={FIELD_LIMITS.email} />
              )}
            </Field>
            <Field id={id("phone")} label={<ContentText text={f.phone} />} required>
              {(p) => (
                <Input
                  {...p}
                  type="tel"
                  name="phone"
                  autoComplete="tel"
                  inputMode="tel"
                  maxLength={FIELD_LIMITS.phone}
                />
              )}
            </Field>
          </div>

          <Field id={id("service")} label={<ContentText text={f.service} />} required>
            {(p) => (
              <NativeSelect {...p} name="service" defaultValue="">
                <option value="">{f.service_placeholder}</option>
                {f.service_options.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>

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

          <Field id={id("message")} label={<ContentText text={f.message} />}>
            {(p) => <Textarea {...p} name="message" maxLength={FIELD_LIMITS.message} />}
          </Field>

          <p className="lead-form-consent">
            <ContentText text={f.consent} />
          </p>

          <div className="lead-form-submit">
            <Button type="submit" disabled>
              <ContentText text={f.send_message} />
            </Button>
            {mode === "preview" && <Todo>Sending is connected in Phase 4</Todo>}
          </div>
        </form>
      </div>

      {section.image && (
        <SectionImage
          image={section.image}
          ratio="3/2"
          mode={mode}
          sizes="480px"
          className="contact-media reveal"
        />
      )}
    </div>
  );
}
