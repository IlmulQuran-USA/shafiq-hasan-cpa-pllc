import "server-only";
import { Resend } from "resend";
import { fill, isUuid } from "@/lib/admin/format";
import { adminText, firmName, siteDomain } from "@/lib/admin/text";
import { headerSafe } from "@/lib/forms/email";

/*
 * The email to a person when another team member gives them leads (docs/admin-v2-plan.md
 * P3). The database decides whether one is due (admin_assign_notify / admin_bulk_notify:
 * newly given to another current member, at most one per person in 10 minutes) and hands
 * over the person's sign-in address with the assignment; it never goes to the browser.
 * Sent through Resend from LEADS_FROM_EMAIL, with the Resend key only (never the
 * Supabase secret key). The email holds no lead details: how many, by whom (the name
 * the admin shows), and a link to the lead or to My leads. Logs carry a code only.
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

/** The subject and the text: no lead details, the giver's name, a count and one link. */
export function assignEmail(notice: AssignNotice) {
  const one = notice.count === 1 && notice.lead !== null;
  const link = new URL(one ? `/admin/leads/${notice.lead}` : "/admin/leads?view=mine", siteDomain).toString();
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
export async function sendAssignEmail(notice: AssignNotice): Promise<"sent" | "failed"> {
  // By their own names (no computed reads: tests/unit/security/secret-key-readers.test.ts).
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.LEADS_FROM_EMAIL?.trim();
  if (!key || !from) {
    console.warn("[admin] assignment email not configured (missing variable)");
    return "failed";
  }
  const { subject, text } = assignEmail(notice);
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
