import "server-only";
import { Resend } from "resend";
import { fill, isUuid } from "@/lib/admin/format";
import { adminText, firmName, siteDomain } from "@/lib/admin/text";
import { sameOriginHeaders } from "@/lib/admin/origin";
import { headerSafe } from "@/lib/forms/email";
import { liveHosts } from "@/lib/visits/hosts";

/*
 * The email to a person when another team member gives them leads (docs/admin-v2-plan.md
 * P3). The database decides whether one is due (admin_assign_notify / admin_bulk_notify:
 * newly given to another current member, at most one per person in 10 minutes) and hands
 * over the person's sign-in address with the assignment; it never goes to the browser.
 * Sent through Resend from LEADS_FROM_EMAIL, with the Resend key only (never the
 * Supabase secret key). The email holds no lead details: how many, by whom (the name
 * the admin shows), and a link to the lead or to My leads. Logs carry a code only.
 *
 * The link's address: the one the member is signed in at, but only when that host is one
 * of the site's own (linkHosts); otherwise the site's address in content/site.json.
 */

export type AssignNotice = { email: string; by: string | null; count: number; lead: string | null };

const t = adminText.assign_email;
const TIMEOUT_MS = 10_000;

/** The notice from the database, or null when there is none or it is not one. */
export function readNotice(data: unknown): AssignNotice | null {
  if (!data || typeof data !== "object") return null;
  const n = (data as { notice?: unknown }).notice;
  if (!n || typeof n !== "object") return null;
  const { email, by, count, lead } = n as Record<string, unknown>;
  if (typeof email !== "string" || !email.includes("@") || email.length > 254) return null;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1) return null;
  if (lead !== null && lead !== undefined && !isUuid(lead)) return null;
  return {
    email,
    by: typeof by === "string" && by.trim() ? by : null,
    count,
    lead: count === 1 && isUuid(lead) ? lead : null,
  };
}

/**
 * The hosts the email's link may use, none of them from a request: the site's own
 * (content/site.json's, with and without "www.", the list the visit counter accepts) and
 * the project's production host that Vercel sets (VERCEL_PROJECT_PRODUCTION_URL, a host
 * name without "https://"; before launch, the address the firm uses the admin at).
 */
export function linkHosts(): string[] {
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim().toLowerCase();
  const extra = production && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(production) ? [production] : [];
  return [...new Set([...liveHosts(), ...extra])];
}

/**
 * The host the member is signed in at, from the Server Action's request headers: only
 * when they pass the admin's origin check (Sec-Fetch-Site same-origin and an Origin equal
 * to the host); null otherwise. linkBase still accepts it only if it is in linkHosts().
 */
export function memberHost(headers: Pick<Headers, "get">): string | null {
  if (!sameOriginHeaders(headers)) return null;
  try {
    return new URL(headers.get("origin") ?? "").host || null;
  } catch {
    return null;
  }
}

/** The address of the link: https:// and the member's host when it is one of linkHosts(); else site.json's. */
export function linkBase(host: string | null | undefined): string {
  const h = host?.trim().toLowerCase();
  return h && linkHosts().includes(h) ? `https://${h}` : siteDomain;
}

/** The subject and the text: no lead details, the giver's name, a count and one link. */
export function assignEmail(notice: AssignNotice, base: string = siteDomain) {
  const one = notice.count === 1 && notice.lead !== null;
  const link = new URL(one ? `/admin/leads/${notice.lead}` : "/admin/leads?view=mine", base).toString();
  // One line each, and no control characters from the name.
  const by = headerSafe(notice.by ?? adminText.audit.someone);
  const n = notice.count.toLocaleString("en-US");
  const subject = notice.count === 1 ? t.subject_one : fill(t.subject_many, { n });
  const text = [
    notice.count === 1 ? fill(t.line_one, { by, firm: firmName }) : fill(t.line_many, { by, n, firm: firmName }),
    "",
    one ? fill(t.open_one, { link }) : fill(t.open_many, { link }),
    "",
    t.privacy,
    t.limit,
  ].join("\n");
  return { subject, text };
}

/** Sends it; "sent" or "failed" (the assignment is saved either way). */
export async function sendAssignEmail(notice: AssignNotice, base: string = siteDomain): Promise<"sent" | "failed"> {
  // By their own names (no computed reads: tests/unit/security/secret-key-readers.test.ts).
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.LEADS_FROM_EMAIL?.trim();
  if (!key || !from) {
    console.warn("[admin] assignment email not configured (missing variable)");
    return "failed";
  }
  const { subject, text } = assignEmail(notice, base);
  try {
    const { error } = await new Resend(key).emails.send(
      { from: headerSafe(from), to: [headerSafe(notice.email)], subject, text },
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    if (error) {
      console.warn(
        `[admin] assignment email failed (resend:${headerSafe(String(error.name ?? "error")).slice(0, 60)})`,
      );
      return "failed";
    }
  } catch (err) {
    console.warn(`[admin] assignment email failed (resend-exception:${err instanceof Error ? err.name : "unknown"})`);
    return "failed";
  }
  return "sent";
}
