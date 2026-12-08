import "server-only";
import { Resend } from "resend";
import type { GlobalContent } from "@/lib/content/rules";
import { formEnv } from "./env";
import type { Lead } from "./schema";

/** A header value: no line breaks or other control characters (header injection), one line. */
export function headerSafe(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Escapes text for HTML (body and attribute values). */
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

type EmailContent = Pick<GlobalContent, "form" | "formEmail">;

/** The lead's fields as label/value rows, in the form's order; empty optional fields are left out. */
export function leadRows(lead: Lead, site: EmailContent): [string, string][] {
  const f = site.form;
  const e = site.formEmail;
  const rows: [string, string][] = [[e.form_label, e.form_names[lead.form]]];
  const add = (label: string, value: string) => {
    if (value !== "") rows.push([label, value]);
  };
  switch (lead.form) {
    case "contact":
      add(f.first_name, lead.first_name);
      add(f.last_name, lead.last_name);
      add(f.company, lead.company);
      add(f.email, lead.email);
      add(f.phone, lead.phone);
      add(f.preferred_contact, lead.preferred_contact);
      add(f.service, lead.service);
      add(f.industry, lead.industry);
      add(f.heard_about, lead.heard_about);
      add(f.reminders, lead.reminders ? e.yes : e.no);
      add(f.message, lead.message);
      break;
    case "home":
      add(f.name, lead.name);
      add(f.email, lead.email);
      add(f.phone, lead.phone);
      add(f.service, lead.service);
      add(f.preferred_contact, lead.preferred_contact);
      add(f.message, lead.message);
      break;
    case "callback":
      add(f.name, lead.name);
      add(f.phone, lead.phone);
      add(f.service, lead.service);
      add(f.best_time, lead.best_time);
      break;
  }
  return rows;
}

export function leadName(lead: Lead): string {
  return lead.form === "contact" ? `${lead.first_name} ${lead.last_name}` : lead.name;
}

export interface LeadEmail {
  subject: string;
  text: string;
  html: string;
  /** The lead's email when given, so the firm can answer with Reply. */
  replyTo?: string;
}

/**
 * The email to the firm. Every value is escaped in the HTML body; the subject and
 * Reply-To carry no line breaks. Plain text first, HTML alongside.
 */
export function buildLeadEmail(lead: Lead, site: EmailContent): LeadEmail {
  const e = site.formEmail;
  const rows = leadRows(lead, site);
  const subject = headerSafe(`${e.subject}: ${e.form_names[lead.form]}, ${leadName(lead)}`);
  const text = [e.intro, "", ...rows.map(([label, value]) => `${label}: ${value}`)].join("\n");
  const cell = "padding:6px 12px 6px 0;vertical-align:top;text-align:left;";
  const html = [
    `<p>${escapeHtml(e.intro)}</p>`,
    `<table role="presentation" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:15px;">`,
    ...rows.map(
      ([label, value]) =>
        `<tr><th scope="row" style="${cell}">${escapeHtml(label)}</th><td style="${cell}white-space:pre-wrap;">${escapeHtml(value)}</td></tr>`,
    ),
    `</table>`,
  ].join("\n");
  const replyTo = lead.form !== "callback" && lead.email !== "" ? headerSafe(lead.email) : undefined;
  return { subject, text, html, replyTo };
}

export type SendResult = { ok: true } | { ok: false; reason: string };

/**
 * Sends the lead email through Resend to LEADS_NOTIFY_EMAIL. Never throws. The
 * failure reason is a short code safe to log (no lead contents, no key).
 */
/** Longest wait for Resend; the database insert still runs after it. */
const SEND_TIMEOUT_MS = 8_000;

export async function sendLeadEmail(email: LeadEmail): Promise<SendResult> {
  const env = formEnv();
  if (!env.resendKey || !env.from || !env.notify) return { ok: false, reason: "email-not-configured" };
  try {
    const resend = new Resend(env.resendKey);
    const { error } = await resend.emails.send({
      from: headerSafe(env.from),
      to: [headerSafe(env.notify)],
      subject: email.subject,
      text: email.text,
      html: email.html,
      ...(email.replyTo ? { replyTo: email.replyTo } : {}),
    },
    // A slow Resend must not use up the function's time before the lead is stored.
    { signal: AbortSignal.timeout(SEND_TIMEOUT_MS) });
    if (error) return { ok: false, reason: `resend:${headerSafe(String(error.name ?? "error")).slice(0, 60)}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: `resend-exception:${err instanceof Error ? err.name : "unknown"}` };
  }
}
