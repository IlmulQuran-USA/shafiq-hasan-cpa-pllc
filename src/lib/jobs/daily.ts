import "server-only";
import { Resend } from "resend";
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
type JobAnswer = {
  day: string;
  deleted: { codes: number; salts: number };
  email: { audit: Head | null; notes: Head | null } | null;
};

const TIMEOUT_MS = 8_000;

type Env = ReturnType<typeof jobEnv>;
type RpcResult = { ok: true; data: unknown } | { ok: false; code: string; status: number | null };

async function rpc(env: Env, fn: string, args: Record<string, unknown>): Promise<RpcResult> {
  try {
    const res = await fetch(`${env.url!.replace(/\/+$/, "")}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: env.key!, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false, code: `http:${res.status}`, status: res.status };
    return { ok: true, data: await res.json() };
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError";
    return { ok: false, code: timeout ? "timeout" : "network", status: null };
  }
}

/** The Monday email: the two fingerprints, their numbers and one sentence on how to compare them. */
export function chainEmail(day: string, heads: NonNullable<JobAnswer["email"]>) {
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
    heads.audit ? fill(t.audit, { seq: number(heads.audit.seq), head: heads.audit.head }) : "",
    heads.notes && heads.notes.seq > 0
      ? fill(t.notes, { seq: number(heads.notes.seq), head: heads.notes.head })
      : t.no_notes,
    "",
    t.compare,
    "",
    t.keep,
    "",
    t.sent_by,
  ].filter((line, i, all) => line !== "" || (i > 0 && all[i - 1] !== ""));
  return { subject: headerSafe(fill(t.subject, { firm: firmName, date })), text: lines.join("\n") };
}

function isAnswer(data: unknown): data is JobAnswer {
  if (!data || typeof data !== "object") return false;
  const a = data as Partial<JobAnswer>;
  return typeof a.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.day) && "email" in a;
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
  if (!email) return "done";

  if (!env.resendKey || !env.from || !env.to) {
    console.error("[jobs] record email not configured (missing variable)");
    return "failed";
  }
  const message = chainEmail(day, email);
  try {
    const { error } = await new Resend(env.resendKey).emails.send(
      { from: headerSafe(env.from), to: [headerSafe(env.to)], subject: message.subject, text: message.text },
      { idempotencyKey: `chain-heads-${day}`, signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    if (error) {
      console.error(`[jobs] record email failed (resend:${headerSafe(String(error.name ?? "error")).slice(0, 60)})`);
      return "failed";
    }
  } catch (err) {
    console.error(`[jobs] record email failed (resend-exception:${err instanceof Error ? err.name : "unknown"})`);
    return "failed";
  }
  const sent = await rpc(env, "daily_job_email_sent", { p_token: token, p_day: day });
  if (!sent.ok) {
    console.error(`[jobs] record email sent, not marked (${sent.code})`);
    return "failed";
  }
  return "done";
}
