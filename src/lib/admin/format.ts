import type { Database } from "@/lib/supabase/database.types";

/** Formatting and parsing shared by the admin screens and the CSV export. */

export type LeadStatus = Database["public"]["Enums"]["lead_status"];
export const STATUSES: readonly LeadStatus[] = ["new", "contacted", "booked", "closed", "spam"];
export const isStatus = (v: unknown): v is LeadStatus =>
  typeof v === "string" && (STATUSES as readonly string[]).includes(v);

/** The firm is in Richardson, Texas: times are shown in US Central time. */
const WHEN = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago",
  dateStyle: "medium",
  timeStyle: "short",
});
export const formatWhen = (iso: string) => WHEN.format(new Date(iso));

const TIME = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", timeStyle: "short" });
const DAY_KEY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" });
const DAY_HEAD = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago",
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});
/** "3:04 PM" in Central time: a line under a day heading. */
export const formatTime = (iso: string) => TIME.format(new Date(iso));
/** "Wednesday, December 16, 2026": the Central-time day of `iso`, for a day heading. */
export const formatDayHead = (iso: string) => DAY_HEAD.format(new Date(iso));

/**
 * Admin v3 C: rows grouped by their Central-time day, in the order given (newest first
 * stays newest first). `at` is each row's ISO time.
 */
export function byDay<T>(rows: readonly T[], at: (row: T) => string) {
  const days: { key: string; head: string; rows: T[] }[] = [];
  for (const row of rows) {
    const key = DAY_KEY.format(new Date(at(row)));
    const last = days.at(-1);
    if (last?.key === key) last.rows.push(row);
    else days.push({ key, head: formatDayHead(at(row)), rows: [row] });
  }
  return days;
}

/** "{n} leads" with { n: 3 } → "3 leads". Unknown names stay as they are. */
export const fill = (template: string, vars: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all));

export const fullName = (first: string, last: string | null) => [first, last].filter(Boolean).join(" ");

/** A page number from the address: 1 when missing or nonsense; capped so it stays an int. */
export function pageParam(v: unknown) {
  const n = typeof v === "string" && /^\d{1,6}$/.test(v) ? Number(v) : 1;
  return Math.max(1, n);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export const NOTE_MAX = 2000;
export const AUDIT_PAGE = 50;

/** How a closed lead ended (C4). "not_recorded" is only for leads closed before v2 (K). */
export type Outcome = Database["public"]["Enums"]["lead_outcome"];
export const OUTCOMES: readonly Outcome[] = ["client", "not_fit", "no_reply"];
export const isOutcome = (v: unknown): v is Outcome =>
  typeof v === "string" && (OUTCOMES as readonly string[]).includes(v);

/** The one-click contact log (2.2), with an optional short note. */
export const CONTACT_KINDS = ["no_answer", "voicemail", "emailed", "spoke"] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];
export const isContactKind = (v: unknown): v is ContactKind =>
  typeof v === "string" && (CONTACT_KINDS as readonly string[]).includes(v);
export const CONTACT_NOTE_MAX = 500;
/** A change to several leads at once: one page at the largest size (N-D9). */
export const BULK_MAX = 30;

/** The database accepts a code from the last 5 minutes (private.fresh_code). */
export const FRESH_CODE_SECONDS = 5 * 60;

/**
 * Whether the owner's dialogs should ask for a code now. A minute is kept in hand, so a
 * dialog opened just before the 5 minutes end asks at once instead of being refused.
 * The database decides in the end; a refusal there (AD001) makes the dialog ask too.
 */
export function codeNeeded(codeAt: number | null, now = Date.now() / 1000): boolean {
  return codeAt === null || now - codeAt > FRESH_CODE_SECONDS - 60 || codeAt - now > 60;
}
