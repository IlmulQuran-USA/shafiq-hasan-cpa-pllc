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
