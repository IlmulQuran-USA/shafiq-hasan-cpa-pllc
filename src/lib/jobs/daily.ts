import "server-only";
import { Resend } from "resend";
import { BUSINESS_DAY_MS, officeTimeBefore } from "@/lib/admin/business-time";
import { fill } from "@/lib/admin/format";
import { adminText, firmName } from "@/lib/admin/text";
import { headerSafe } from "@/lib/forms/email";
import { jobEnv } from "@/lib/jobs/env";

/*
 * The daily job (docs/admin-v2-plan.md L1, G6), run once a day by Vercel Cron through
 * /cron/daily:
 * - every day, the database deletes the visitor codes and salts of earlier days;
 * - on Monday (Central time), it hands back the newest fingerprint and entry number of
 *   the log's chain and of the notes' chain, and this module emails them to the owner
 *   (CHAIN_HEAD_EMAIL) through Resend. Fingerprints and numbers only: no lead data, no
 *   personal data.
 * - in the same Monday email, "Leads last week" (docs/admin-v2-plan.md P1): counts only,
 *   from the database through the job's own token (daily_job_lead_numbers), with the
 *   Dashboard's definitions. The "New for more than one business day" cutoff is office
 *   time, so it is computed here, as for the Dashboard (C11). If the numbers cannot be
 *   read, the email still goes, with one line saying so: the fingerprints come first.
 * - first of all, the retention rule (docs/admin-v2-plan.md P4): while an owner has it on,
 *   the database deletes the leads older than the firm's period, at most 200 a day, as
 *   an owner's delete (logged, reason "retention", no person). It runs before the rest so
 *   a Monday's fingerprints already include the day's deletions. While the rule is on,
 *   the Monday email says how many leads it will delete in the coming week (a number
 *   only). Until its migration is pushed the database does not know the function (404):
 *   the rule is skipped, the rest runs as before.
 *
 * The database decides everything: today's date, whether it is Monday, whether the
 * email already went out today. A second run on the same day deletes nothing more and
 * sends nothing: the day is marked once Resend has accepted the email, and the day is
 * Resend's idempotency key, so two runs at the same moment still send one email.
 *
 * A failure is logged with a short code, never with a value (no token, no address, no
 * fingerprint).
 */

export type JobOutcome = "done" | "refused" | "failed";

/** The token of `Authorization: Bearer <token>`, in the shape the database accepts (32 to 128 visible characters), or null. */
export function bearerToken(header: string | null): string | null {
  const m = /^Bearer ([\x21-\x7e]{32,128})$/.exec(header ?? "");
  return m ? m[1] : null;
}

type Head = { seq: number; head: string };
/** The Monday's lead numbers (counts and two dates only). */
export type LeadNumbers = {
  week: { from: string; to: string };
  received: number;
  still_new: number;
  new_late: number;
  overdue: number;
  unassigned: number;
};
/** The retention rule's answer: counts only. */
export type Retention = { on: boolean; deleted: number; week: number };
type JobAnswer = {
  day: string;
  deleted: { codes: number; salts: number };
  email: { audit: Head | null; notes: Head | null } | null;
};

const TIMEOUT_MS = 8_000;

type Env = ReturnType<typeof jobEnv>;
type RpcResult =
  | { ok: true; data: unknown }
  | { ok: false; code: string; status: number | null };

async function rpc(
  env: Env,
  fn: string,
  args: Record<string, unknown>,
): Promise<RpcResult> {
  try {
    const res = await fetch(
      `${env.url!.replace(/\/+$/, "")}/rest/v1/rpc/${fn}`,
      {
        method: "POST",
        headers: { apikey: env.key!, "Content-Type": "application/json" },
        body: JSON.stringify(args),
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (!res.ok)
      return { ok: false, code: `http:${res.status}`, status: res.status };
    return { ok: true, data: await res.json() };
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError";
    return { ok: false, code: timeout ? "timeout" : "network", status: null };
  }
}

/** "December 7" (Central dates as they are; the day is fixed at noon UTC). */
const shortDate = (day: string, year = false) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    ...(year ? { year: "numeric" } : {}),
  });

/** "Leads last week": the numbers, or one line when they could not be read. */
function leadLines(numbers: LeadNumbers | null): string[] {
  const t = adminText.chain_email;
  if (!numbers) return [t.leads_unavailable];
  const n = (v: number) => v.toLocaleString("en-US");
  return [
    fill(t.leads_title, {
      from: shortDate(numbers.week.from),
      to: shortDate(numbers.week.to, true),
    }),
    fill(t.leads_received, { n: n(numbers.received) }),
    fill(t.leads_still_new, { n: n(numbers.still_new) }),
    "",
    t.leads_now,
    fill(t.leads_new_late, { n: n(numbers.new_late) }),
    fill(t.leads_overdue, { n: n(numbers.overdue) }),
    fill(t.leads_unassigned, { n: n(numbers.unassigned) }),
  ];
}

/**
 * The retention rule's line: the coming week's number while the rule is on; one line when
 * the rule's answer could not be read ("unread"); nothing while it is off or not there yet.
 */
function retentionLines(retention: Retention | "unread" | null): string[] {
  const t = adminText.chain_email;
  if (retention === "unread") return ["", t.retention_unavailable];
  if (!retention?.on) return [];
  return [
    "",
    fill(t.retention_week, { n: retention.week.toLocaleString("en-US") }),
  ];
}

/**
 * The Monday email: the two fingerprints, their numbers and one sentence on how to
 * compare them; then "Leads last week" (numbers only, or one line when they could not
 * be read); then, while the retention rule is on, its line for the coming week.
 */
export function chainEmail(
  day: string,
  heads: NonNullable<JobAnswer["email"]>,
  numbers: LeadNumbers | null,
  retention: Retention | "unread" | null = null,
) {
  const t = adminText.chain_email;
  const date = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const number = (n: number) => n.toLocaleString("en-US");
  const lines = [
    fill(t.intro, { date }),
    "",
    heads.audit
      ? fill(t.audit, { seq: number(heads.audit.seq), head: heads.audit.head })
      : "",
    heads.notes && heads.notes.seq > 0
      ? fill(t.notes, { seq: number(heads.notes.seq), head: heads.notes.head })
      : t.no_notes,
    "",
    t.compare,
    "",
    t.keep,
    "",
    ...leadLines(numbers),
    ...retentionLines(retention),
    "",
    t.sent_by,
  ].filter((line, i, all) => line !== "" || (i > 0 && all[i - 1] !== ""));
  return {
    subject: headerSafe(fill(t.subject, { firm: firmName, date })),
    text: lines.join("\n"),
  };
}

const count = (v: unknown) =>
  typeof v === "number" && Number.isInteger(v) && v >= 0;
const isDay = (v: unknown) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

function isNumbers(data: unknown): data is LeadNumbers {
  if (!data || typeof data !== "object") return false;
  const n = data as Record<string, unknown>;
  const week = n.week as Record<string, unknown> | null | undefined;
  return (
    !!week &&
    isDay(week.from) &&
    isDay(week.to) &&
    ["received", "still_new", "new_late", "overdue", "unassigned"].every((k) =>
      count(n[k]),
    )
  );
}

/** The lead numbers for the Monday email, or null (logged with a code) when they cannot be read. */
async function leadNumbers(
  env: Env,
  token: string,
  now: Date,
): Promise<LeadNumbers | null> {
  const newBefore = officeTimeBefore(now, BUSINESS_DAY_MS).toISOString();
  const res = await rpc(env, "daily_job_lead_numbers", {
    p_token: token,
    p_new_before: newBefore,
  });
  if (!res.ok) {
    console.error(`[jobs] lead numbers failed (${res.code})`);
    return null;
  }
  if (!isNumbers(res.data)) {
    console.error("[jobs] lead numbers failed (answer)");
    return null;
  }
  return res.data;
}

function isRetention(data: unknown): data is Retention {
  if (!data || typeof data !== "object") return false;
  const r = data as Record<string, unknown>;
  return typeof r.on === "boolean" && count(r.deleted) && count(r.week);
}

/**
 * The retention rule's run (P4). "refused" when the database does not know the token;
 * null when the function is not there yet (its migration not pushed: PostgREST's 404);
 * "unread" when it failed (logged with a code; the rest of the job still runs).
 */
async function runRetention(
  env: Env,
  token: string,
): Promise<Retention | "refused" | "unread" | null> {
  const res = await rpc(env, "daily_job_retention", { p_token: token });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      console.error(`[jobs] daily job refused (${res.code})`);
      return "refused";
    }
    if (res.status === 404) {
      console.error("[jobs] retention not available (http:404)");
      return null;
    }
    console.error(`[jobs] retention failed (${res.code})`);
    return "unread";
  }
  if (!isRetention(res.data)) {
    console.error("[jobs] retention failed (answer)");
    return "unread";
  }
  return res.data;
}

function isAnswer(data: unknown): data is JobAnswer {
  if (!data || typeof data !== "object") return false;
  const a = data as Partial<JobAnswer>;
  return (
    typeof a.day === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(a.day) &&
    "email" in a
  );
}

/**
 * Runs the day's job with the token of Vercel's cron call. "refused" when the database
 * does not know the token (the route then answers "not found").
 */
export async function runDailyJob(token: string): Promise<JobOutcome> {
  const env = jobEnv();
  if (!env.url || !env.key) {
    console.error("[jobs] daily job not configured (missing variable)");
    return "failed";
  }
  const retention = await runRetention(env, token);
  if (retention === "refused") return "refused";
  const run = await rpc(env, "run_daily_job", { p_token: token });
  if (!run.ok) {
    if (run.status === 401 || run.status === 403) {
      console.error(`[jobs] daily job refused (${run.code})`);
      return "refused";
    }
    console.error(`[jobs] daily job failed (${run.code})`);
    return "failed";
  }
  if (!isAnswer(run.data)) {
    console.error("[jobs] daily job failed (answer)");
    return "failed";
  }
  const { day, email } = run.data;
  // A failed retention run is logged above; the job answers 500 once the rest is done.
  const outcome: JobOutcome = retention === "unread" ? "failed" : "done";
  if (!email) return outcome;

  if (!env.resendKey || !env.from || !env.to) {
    console.error("[jobs] record email not configured (missing variable)");
    return "failed";
  }
  const message = chainEmail(
    day,
    email,
    await leadNumbers(env, token, new Date()),
    retention,
  );
  try {
    const { error } = await new Resend(env.resendKey).emails.send(
      {
        from: headerSafe(env.from),
        to: [headerSafe(env.to)],
        subject: message.subject,
        text: message.text,
      },
      {
        idempotencyKey: `chain-heads-${day}`,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (error) {
      console.error(
        `[jobs] record email failed (resend:${headerSafe(String(error.name ?? "error")).slice(0, 60)})`,
      );
      return "failed";
    }
  } catch (err) {
    console.error(
      `[jobs] record email failed (resend-exception:${err instanceof Error ? err.name : "unknown"})`,
    );
    return "failed";
  }
  const sent = await rpc(env, "daily_job_email_sent", {
    p_token: token,
    p_day: day,
  });
  if (!sent.ok) {
    console.error(`[jobs] record email sent, not marked (${sent.code})`);
    return "failed";
  }
  return outcome;
}
