"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useForm, type FieldErrors, type UseFormRegister } from "react-hook-form";
import { CircleAlert, Phone } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { submitLead, type SubmitLeadResult } from "@/actions/submit-lead";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { FIELD_LIMITS, FORM_NAMES, turnstileAction, type FormVariant } from "@/lib/forms/limits";
import { leadResolver } from "@/lib/forms/resolver";
import { leadSchema, type LeadErrorCode, type LeadOptions } from "@/lib/forms/schema";
import { TurnstileBox } from "./turnstile-box";

/** Every visible text of the form, rendered from content/site.json by the page. */
export interface LeadFormText {
  name: ReactNode;
  first_name: ReactNode;
  last_name: ReactNode;
  company: ReactNode;
  email: ReactNode;
  phone: ReactNode;
  preferred_contact: ReactNode;
  service: ReactNode;
  industry: ReactNode;
  message: ReactNode;
  heard_about: ReactNode;
  reminders: ReactNode;
  best_time: ReactNode;
  consent: ReactNode;
  submit: ReactNode;
  sending: ReactNode;
  error_summary: ReactNode;
  verify_failed: ReactNode;
  send_failed: ReactNode;
  /** "Call 214-256-4111" (`ui.cta_call`), shown with `send_failed`. */
  call: ReactNode;
  errors: Record<LeadErrorCode, ReactNode>;
}

export interface LeadFormProps {
  variant: FormVariant;
  /** Prefix for field ids; also the form's accessible name (the section heading). */
  headingId: string;
  options: LeadOptions;
  /** The empty first option of "Service needed" (an <option> holds plain text only). */
  servicePlaceholder: string;
  /** Example text in the empty fields (placeholder attributes hold plain text only). */
  placeholders: LeadPlaceholders;
  text: LeadFormText;
  privacy?: { href: string; label: ReactNode };
  /** `tel:` link of the firm's phone. */
  phoneHref: string;
  /** NEXT_PUBLIC_TURNSTILE_SITE_KEY, read when the page was built. */
  siteKey: string;
  /** Preview only: shown beside the spam check while the site key is missing. */
  siteKeyNote?: ReactNode;
}

/** Example text in the empty fields, from content/site.json (forms.labels.placeholders). */
export interface LeadPlaceholders {
  name: string;
  first_name: string;
  last_name: string;
  company: string;
  email: string;
  phone: string;
  message: string;
  industry: string;
  heard_about: string;
}

type Values = Record<string, string | boolean>;
type FormError = "summary" | "verify_failed" | "send_failed" | null;

/** Field order per variant (docs/02-SITE-STRUCTURE.md "Forms"): focus goes to the first wrong one. */
const ORDER: Record<FormVariant, readonly string[]> = {
  full: ["first_name", "last_name", "company", "email", "phone", "preferred_contact", "service", "industry", "message", "heard_about", "reminders"],
  short: ["name", "email", "phone", "service", "preferred_contact", "message"],
  callback: ["name", "phone", "service", "best_time"],
};

function defaults(variant: FormVariant, options: LeadOptions): Values {
  const form = FORM_NAMES[variant];
  if (variant === "callback") return { form, name: "", phone: "", service: "", best_time: options.bestTime[0] ?? "" };
  if (variant === "short") return { form, name: "", email: "", phone: "", service: "", preferred_contact: "", message: "" };
  return {
    form,
    first_name: "",
    last_name: "",
    company: "",
    email: "",
    phone: "",
    preferred_contact: "",
    service: "",
    industry: "",
    message: "",
    heard_about: "",
    reminders: false,
  };
}

/** How long the send button waits for the spam check before giving up. */
const TOKEN_WAIT_MS = 20_000;

/**
 * The lead form (docs/04-ARCHITECTURE.md "How a form submission flows"). React Hook
 * Form checks each field with the shared Zod schema before anything is sent, then
 * `submitLead` checks everything again on the server. On success the server sends the
 * visitor to /thank-you.
 *
 * States: default, hover, focus-visible (CSS); disabled and loading (the button while
 * sending); field errors (red border, icon and text, linked with aria-describedby,
 * focus on the first wrong field); form errors in an alert region (spam check failed;
 * sending failed, with the phone number); success (the redirect).
 */
export function LeadForm(props: LeadFormProps) {
  const { variant, headingId, options, servicePlaceholder, placeholders, text, privacy, phoneHref, siteKey, siteKeyNote } = props;
  const schema = useMemo(() => leadSchema(options), [options]);
  const { register, handleSubmit, setError, setFocus, formState } = useForm<Values>({
    resolver: leadResolver<Values>(schema),
    defaultValues: defaults(variant, options),
    // Focus is moved by `focusFirst` in the order the visitor sees the fields; React Hook
    // Form's own focus follows the order fields were registered, which differs.
    shouldFocusError: false,
  });
  const { errors } = formState;

  const formRef = useRef<HTMLFormElement>(null);
  const honeypot = useRef<HTMLInputElement>(null);
  const shownAt = useRef<number | null>(null);
  const sending = useRef(false);
  const tokenLost = useRef(false);
  const token = useRef<string | null>(null);
  const waiters = useRef<((t: string | null) => void)[]>([]);
  const [active, setActive] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [formError, setFormError] = useState<FormError>(null);
  const [waiting, setWaiting] = useState(false);
  const [pending, startTransition] = useTransition();

  // The fill-time check starts when the form is on screen and working.
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  // Load the spam check only once the visitor shows interest: focus or touch the form,
  // or scroll it into view. Never on page load (docs/00-PERFORMANCE.md §3).
  useEffect(() => {
    const form = formRef.current;
    if (!form || active) return;
    const activate = () => setActive(true);
    let observer: IntersectionObserver | undefined;
    const onScroll = () => {
      window.removeEventListener("scroll", onScroll);
      observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && activate(), {
        rootMargin: "200px 0px",
      });
      observer.observe(form);
    };
    form.addEventListener("focusin", activate);
    form.addEventListener("pointerdown", activate);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      form.removeEventListener("focusin", activate);
      form.removeEventListener("pointerdown", activate);
      window.removeEventListener("scroll", onScroll);
      observer?.disconnect();
    };
  }, [active]);

  const settle = (value: string | null) => {
    token.current = value;
    tokenLost.current = value === null;
    const list = waiters.current;
    waiters.current = [];
    for (const resolve of list) resolve(value);
  };

  const waitForToken = () =>
    token.current
      ? Promise.resolve(token.current)
      : new Promise<string | null>((resolve) => {
          waiters.current.push(resolve);
          setTimeout(() => resolve(token.current), TOKEN_WAIT_MS);
        });

  /** Tokens are single-use: after any answer from the server, ask for a new one. */
  const freshToken = () => {
    token.current = null;
    setResetKey((k) => k + 1);
  };

  const onValid = (values: Values) => {
    // One send at a time: Enter in a field while sending does not send again.
    if (sending.current) return;
    sending.current = true;
    setFormError(null);
    setActive(true);
    // The spam check failed to load or its token expired: try again now, not after the wait.
    if (tokenLost.current) freshToken();
    startTransition(async () => {
      try {
        setWaiting(true);
        const t = await waitForToken();
        setWaiting(false);
        if (!t) {
          setFormError("verify_failed");
          freshToken();
          return;
        }
        let result: SubmitLeadResult | undefined;
        try {
          result = await submitLead({
            ...values,
            website: honeypot.current?.value ?? "",
            elapsed: shownAt.current === null ? null : Math.round(performance.now() - shownAt.current),
            token: t,
          });
        } catch (err) {
          // The redirect to /thank-you is Next.js's to handle; anything else (offline,
          // a server error) shows the error with the phone number, entries kept.
          unstable_rethrow(err);
          freshToken();
          setFormError("send_failed");
          return;
        }
        // On success the server redirects to /thank-you and this line is not reached.
        freshToken();
        if (!result) return;
        if (result.status === "invalid") {
          const wrong = ORDER[variant].filter((name) => result.fields[name]);
          // A field this form does not show (a page left open across an update): the
          // visitor cannot fix it, so offer the phone instead of an empty summary.
          if (wrong.length === 0) {
            setFormError("send_failed");
            return;
          }
          for (const name of wrong) setError(name, { type: "server", message: result.fields[name] });
          setFormError("summary");
          focusFirst(wrong);
          return;
        }
        setFormError(result.status);
      } finally {
        setWaiting(false);
        sending.current = false;
      }
    });
  };

  const focusFirst = (wrong: readonly string[]) => {
    const first = ORDER[variant].find((name) => wrong.includes(name));
    if (first) setFocus(first);
  };

  const onInvalid = (invalid: FieldErrors<Values>) => {
    setFormError("summary");
    focusFirst(Object.keys(invalid));
  };

  const id = (name: string) => `${headingId}-${name}`;
  const errorOf = (name: string): ReactNode => {
    const code = errors[name]?.message as LeadErrorCode | undefined;
    return code ? (text.errors[code] ?? text.errors.required) : undefined;
  };
  const busy = pending || waiting;

  const f: FieldsProps = { variant, id, register, errorOf, text, options, servicePlaceholder, placeholders };

  return (
    <form
      ref={formRef}
      method="post"
      noValidate
      aria-labelledby={headingId}
      aria-busy={busy || undefined}
      className="lead-form reveal"
      onSubmit={(event) => handleSubmit(onValid, onInvalid)(event)}
    >
      {/* The form's name, stored as leads.form (docs/02 "Forms"). The fill time for the
          3-second check is measured in the browser and sent with the form (onValid). */}
      <input type="hidden" {...register("form")} />
      {/* Honeypot (CLAUDE.md §5): people never see it; a bot that fills it is dropped. */}
      <div hidden>
        <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" aria-hidden="true" />
      </div>

      <Fields {...f} />

      <div className="lead-form-consent">
        <p>{text.consent}</p>
        {privacy && (
          <p>
            <Link href={privacy.href} className="lead-form-privacy">
              {privacy.label}
            </Link>
          </p>
        )}
      </div>

      <div className="lead-form-end">
        <div className="lead-form-verify">
          <TurnstileBox
            siteKey={siteKey}
            action={turnstileAction(FORM_NAMES[variant])}
            active={active}
            resetKey={resetKey}
            onToken={(t) => settle(t)}
            onLost={() => settle(null)}
          />
          {siteKeyNote}
        </div>

        {/* Always in the document, so screen readers announce what appears in it. */}
        <div role="alert" className="lead-form-alert-region">
          {formError === "summary" && Object.keys(errors).length > 0 && (
            <p className="lead-form-alert">
              <CircleAlert aria-hidden="true" focusable="false" />
              <span>{text.error_summary}</span>
            </p>
          )}
          {formError === "verify_failed" && (
            <p className="lead-form-alert">
              <CircleAlert aria-hidden="true" focusable="false" />
              <span>{text.verify_failed}</span>
            </p>
          )}
          {formError === "send_failed" && (
            <div className="lead-form-alert">
              <CircleAlert aria-hidden="true" focusable="false" />
              <div>
                <p>{text.send_failed}</p>
                <p>
                  <a href={phoneHref} className="lead-form-call">
                    <Phone aria-hidden="true" focusable="false" />
                    {text.call}
                  </a>
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="lead-form-submit">
          <Button type="submit" loading={busy}>
            {busy ? text.sending : text.submit}
          </Button>
        </div>
      </div>
    </form>
  );
}

interface FieldsProps {
  variant: FormVariant;
  id: (name: string) => string;
  register: UseFormRegister<Values>;
  errorOf: (name: string) => ReactNode;
  text: LeadFormText;
  options: LeadOptions;
  servicePlaceholder: string;
  placeholders: LeadPlaceholders;
}

/** The fields of one variant, in the order of docs/02-SITE-STRUCTURE.md "Forms". */
function Fields({ variant, id, register, errorOf, text, options, servicePlaceholder, placeholders: ph }: FieldsProps) {
  const name = (
    <Field id={id("name")} label={text.name} required error={errorOf("name")}>
      {(p) => <Input {...p} {...register("name")} autoComplete="name" maxLength={FIELD_LIMITS.name} placeholder={ph.name} />}
    </Field>
  );
  const email = (
    <Field id={id("email")} label={text.email} required error={errorOf("email")}>
      {(p) => (
        <Input
          {...p}
          {...register("email")}
          type="email"
          autoComplete="email"
          spellCheck={false}
          maxLength={FIELD_LIMITS.email}
          placeholder={ph.email}
        />
      )}
    </Field>
  );
  const phone = (
    <Field id={id("phone")} label={text.phone} required error={errorOf("phone")}>
      {(p) => (
        <Input {...p} {...register("phone")} type="tel" autoComplete="tel" inputMode="tel" maxLength={FIELD_LIMITS.phone} placeholder={ph.phone} />
      )}
    </Field>
  );
  const service = (
    <Field id={id("service")} label={text.service} required error={errorOf("service")}>
      {(p) => (
        <NativeSelect {...p} {...register("service")}>
          <option value="">{servicePlaceholder}</option>
          <Options values={options.service} />
        </NativeSelect>
      )}
    </Field>
  );
  const preferredError = errorOf("preferred_contact");
  const preferredErrorId = id("preferred_contact-error");
  // A function, not an element: `register` runs only for the variants that show the
  // radios, so the call-back form never sends a `preferred_contact` key.
  const preferred = () => (
    <fieldset
      className="radio-group"
      aria-describedby={preferredError ? preferredErrorId : undefined}
      data-invalid={preferredError ? "" : undefined}
    >
      <legend className="field-label">
        {text.preferred_contact}
        <span aria-hidden="true" className="field-required">
          *
        </span>
      </legend>
      <div className="radio-options">
        {options.preferred.map((option) => (
          <label key={option} className="radio-row">
            <input
              type="radio"
              value={option}
              required
              className="radio"
              {...register("preferred_contact")}
            />
            <span>{option}</span>
          </label>
        ))}
      </div>
      {preferredError && (
        <p id={preferredErrorId} className="field-error">
          <CircleAlert aria-hidden="true" focusable="false" />
          <span>{preferredError}</span>
        </p>
      )}
    </fieldset>
  );
  const message = (
    <Field id={id("message")} label={text.message} error={errorOf("message")}>
      {(p) => <Textarea {...p} {...register("message")} maxLength={FIELD_LIMITS.message} placeholder={ph.message} />}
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
        {preferred()}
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
        <Field id={id("best_time")} label={text.best_time} error={errorOf("best_time")}>
          {(p) => (
            <NativeSelect {...p} {...register("best_time")}>
              <Options values={options.bestTime} />
            </NativeSelect>
          )}
        </Field>
      </>
    );
  }

  return (
    <>
      <Pair>
        <Field id={id("first_name")} label={text.first_name} required error={errorOf("first_name")}>
          {(p) => <Input {...p} {...register("first_name")} autoComplete="given-name" maxLength={FIELD_LIMITS.name} placeholder={ph.first_name} />}
        </Field>
        <Field id={id("last_name")} label={text.last_name} required error={errorOf("last_name")}>
          {(p) => <Input {...p} {...register("last_name")} autoComplete="family-name" maxLength={FIELD_LIMITS.name} placeholder={ph.last_name} />}
        </Field>
      </Pair>
      <Field id={id("company")} label={text.company} error={errorOf("company")}>
        {(p) => <Input {...p} {...register("company")} autoComplete="organization" maxLength={FIELD_LIMITS.company} placeholder={ph.company} />}
      </Field>
      <Pair>
        {email}
        {phone}
      </Pair>
      {preferred()}
      {service}
      <Field id={id("industry")} label={text.industry} error={errorOf("industry")}>
        {(p) => (
          <NativeSelect {...p} {...register("industry")}>
            <option value="">{ph.industry}</option>
            <Options values={options.industry} />
          </NativeSelect>
        )}
      </Field>
      {message}
      <Field id={id("heard_about")} label={text.heard_about} error={errorOf("heard_about")}>
        {(p) => (
          <NativeSelect {...p} {...register("heard_about")}>
            <option value="">{ph.heard_about}</option>
            <Options values={options.heard} />
          </NativeSelect>
        )}
      </Field>
      <Checkbox {...register("reminders")} label={text.reminders} />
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
