"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSite } from "@/lib/content";
import { buildLeadEmail, sendLeadEmail } from "@/lib/forms/email";
import { looksLikeBot } from "@/lib/forms/bot";
import { TOKEN_MAX, turnstileAction } from "@/lib/forms/limits";
import { leadOptions } from "@/lib/forms/options";
import { fieldErrors, leadSchema, type LeadErrorCode } from "@/lib/forms/schema";
import { storeLead } from "@/lib/forms/store";
import { verifyTurnstile } from "@/lib/forms/turnstile";
import { pageHref } from "@/lib/site/routes";

/** What the form gets back when it does not go on to /thank-you. Codes only, no text. */
export type SubmitLeadResult =
  | { status: "invalid"; fields: Record<string, LeadErrorCode> }
  | { status: "verify_failed" }
  | { status: "send_failed" };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function clientIp(h: Headers): string | null {
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0];
  return ip?.trim() || null;
}

/**
 * The Server Action of the three lead forms, in the order of docs/04-ARCHITECTURE.md
 * "How a form submission flows":
 *
 * 1. honeypot filled or sent in under 3 seconds → pretend success, store nothing;
 * 2. validate with the shared schema (options from content/site.json) → field errors;
 * 3. verify the Turnstile token with Cloudflare → error, nothing sent or stored;
 * 4. email the lead to the firm (Resend);
 * 5. insert the row into `leads` (Supabase, secret key), even when step 4 failed;
 * 6. go to /thank-you, unless both 4 and 5 failed: then the form shows an error with
 *    the phone number.
 *
 * Logs only short failure codes: never a lead's contents, never a key.
 */
export async function submitLead(input: unknown): Promise<SubmitLeadResult> {
  const thankYou = pageHref("thank-you");
  const { website, elapsed, token, ...fields } = isRecord(input) ? input : {};

  if (looksLikeBot({ website, elapsed })) redirect(thankYou);

  const site = getSite();
  const parsed = leadSchema(leadOptions(site)).safeParse(fields);
  if (!parsed.success) return { status: "invalid", fields: fieldErrors(parsed.error.issues) };

  if (typeof token !== "string" || token === "" || token.length > TOKEN_MAX) return { status: "verify_failed" };
  if (!(await verifyTurnstile(token, clientIp(await headers()), turnstileAction(parsed.data.form)))) return { status: "verify_failed" };

  const lead = parsed.data;
  const sent = await sendLeadEmail(buildLeadEmail(lead, site));
  if (!sent.ok) console.error(`[submitLead] lead email not sent (${sent.reason})`);
  const stored = await storeLead(lead);
  if (!stored.ok) console.error(`[submitLead] lead not stored (${stored.reason})`);

  if (!sent.ok && !stored.ok) return { status: "send_failed" };
  redirect(thankYou);
}
