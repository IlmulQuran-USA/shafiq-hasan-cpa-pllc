import {
  BUSINESS_DAY_MS,
  FIRM_CALENDAR,
  addDays,
  firmDay,
  median,
  officeMsBetween,
  officeTimeBefore,
  weekStart,
  type OfficeCalendar,
} from "@/lib/admin/business-time";
import type { LeadStatus } from "@/lib/admin/format";
import { DEFAULT_QUERY, FORMS, leadsHref, type Form } from "@/lib/admin/leads-query";

/*
 * The Dashboard at /admin (docs/admin-v2-plan.md C11, H, L5): its address, the
 * arguments of admin_dashboard, and the shaping of its answer. Office time is computed
 * here, not in the database (C11).
 */

/** The charts' periods, in days; 30 is the default (H). */
export const RANGES = [30, 90, 365] as const;
export type Range = (typeof RANGES)[number];

/** A chart's "not given" bar (no service, no answer) in the address. Never an option's text. */
export const NOT_GIVEN = "-";
const TEXT_MAX = 200;

export type DashQuery = { range: Range; form: Form | null; service: string | null; heard: string | null };
export const DEFAULT_DASH: DashQuery = { range: 30, form: null, service: null, heard: null };

const one = (v: unknown) => (Array.isArray(v) ? v[0] : v);
const text = (v: unknown) => {
  const s = one(v);
  if (typeof s !== "string") return null;
  const t = s.trim();
  return t === "" || t.length > TEXT_MAX ? null : t;
};

/** The Dashboard's query from the address; anything unknown falls back to the default. */
export function readDashQuery(params: Record<string, string | string[] | undefined>): DashQuery {
  const range = RANGES.find((r) => String(r) === one(params.range)) ?? 30;
  const form = one(params.form);
  return {
    range,
    form: (FORMS as readonly unknown[]).includes(form) ? (form as Form) : null,
    service: text(params.service),
    heard: text(params.heard),
  };
}

export const isFiltered = (q: DashQuery) => Boolean(q.form || q.service || q.heard);

/** The Dashboard's address with `q`, changed by `change`; a filter jumps to the recent leads. */
export function dashHref(q: DashQuery, change: Partial<DashQuery> = {}) {
  const next = { ...q, ...change };
  const s = new URLSearchParams();
  if (next.range !== 30) s.set("range", String(next.range));
  for (const key of ["form", "service", "heard"] as const) if (next[key]) s.set(key, next[key]);
  const str = s.toString();
  return (str ? `/admin?${str}` : "/admin") + (isFiltered(next) ? "#recent" : "");
}

/** The dates of this week, the range and the "New" cutoff (8 office hours back from now). */
export function dashDates(q: DashQuery, now = new Date(), cal: OfficeCalendar = FIRM_CALENDAR) {
  const today = firmDay(now);
  const week = weekStart(today);
  return {
    today,
    weekStart: week,
    weekEnd: addDays(week, 6),
    from: addDays(today, -(q.range - 1)),
    newBefore: officeTimeBefore(now, BUSINESS_DAY_MS, cal),
  };
}

const filterArg = (v: string | null) => (v === null ? undefined : v === NOT_GIVEN ? "" : v);

/** The arguments of admin_dashboard. */
export function dashArgs(q: DashQuery, d: ReturnType<typeof dashDates>) {
  return {
    p_week_start: d.weekStart,
    p_week_end: d.weekEnd,
    p_new_before: d.newBefore.toISOString(),
    p_from: d.from,
    p_form: q.form ?? undefined,
    p_service: filterArg(q.service),
    p_heard: filterArg(q.heard),
  };
}

/** The Leads list for leads received between two days (a point in time on a chart). */
export const leadsBetween = (from: string, to: string) => leadsHref(DEFAULT_QUERY, { from, to });
/** The Leads list for a status over the range (the status chart). */
export const leadsWithStatus = (status: LeadStatus, from: string, to: string) =>
  leadsHref(DEFAULT_QUERY, { status, from, to });

/** The Leads list matching the Dashboard's filter, when the list has that filter (it has no "heard"). */
export function leadsForFilter(q: DashQuery, from: string, to: string) {
  if (q.heard || q.service === NOT_GIVEN) return null;
  return leadsHref(DEFAULT_QUERY, { form: q.form, service: q.service, from, to });
}

// ── The answer ─────────────────────────────────────────────────────────────────────

type Counts = Record<"new" | "contacted" | "booked" | "closed" | "clients" | "spam" | "total", number>;
export type AttentionItem = { id: string; name: string; at?: string; on?: string; person?: string | null };
export type AttentionList = { count: number; items: AttentionItem[] };
export type DashDay = { day: string; leads: number; visits: number; people: number };
export type Keyed = { key: string | null; count: number };
export type DashAnswer = {
  today: string;
  any_leads: boolean;
  cards: { this: Counts; last: Counts };
  attention: { new_late: AttentionList; overdue: AttentionList; unassigned: AttentionList };
  days: DashDay[];
  by_form: Keyed[];
  by_status: Keyed[];
  by_service: Keyed[];
  by_heard: Keyed[];
  first_contact: { week: "this" | "last"; received: string; contacted: string | null }[];
  people: { id: string; name: string; open: number; overdue: number; due_today: number }[] | null;
  mine: { open: number; overdue: number; due_today: number; contacts_this: number; contacts_last: number };
  recent: {
    id: string;
    name: string;
    form: Form;
    status: LeadStatus;
    service: string | null;
    at: string;
    person: string | null;
  }[];
  recent_total: number;
};

export type Unit = "day" | "week" | "month";
export type Period = DashDay & { key: string; unit: Unit; from: string; to: string };

/** Days for 30 days, weeks (from Monday) for 90, months for 12 months; oldest first. */
export function periods(days: DashDay[], range: Range): Period[] {
  const unit: Unit = range <= 30 ? "day" : range <= 90 ? "week" : "month";
  const out: Period[] = [];
  for (const d of days) {
    const key = unit === "day" ? d.day : unit === "week" ? weekStart(d.day) : d.day.slice(0, 7);
    const last = out.at(-1);
    if (last && last.key === key) {
      last.leads += d.leads;
      last.visits += d.visits;
      last.people += d.people;
      last.to = d.day;
    } else {
      out.push({ ...d, key, unit, from: d.day, to: d.day });
    }
  }
  return out;
}

/**
 * Time to first contact (L5): the median office hours from received to the first
 * contact entry, this week and last week, with how many leads had a contact.
 */
export function firstContact(rows: DashAnswer["first_contact"], cal: OfficeCalendar = FIRM_CALENDAR) {
  const week = (w: "this" | "last") => {
    const list = rows.filter((r) => r.week === w);
    const hours = list
      .filter((r) => r.contacted !== null)
      .map((r) => officeMsBetween(new Date(r.received), new Date(r.contacted!), cal) / 3_600_000);
    return { median: median(hours), contacted: hours.length, total: list.length };
  };
  return { this: week("this"), last: week("last") };
}

/** Office hours as text: one decimal under 10 hours, whole hours from there. */
export const formatHours = (h: number) =>
  h.toLocaleString("en-US", { maximumFractionDigits: h < 10 ? 1 : 0, minimumFractionDigits: 0 });

/** Which way a number moved against last week. */
export type Direction = "up" | "down" | "same";

/** The change of a count against last week: its direction and its size. */
export function countChange(now: number, last: number): { dir: Direction; n: number } {
  return { dir: now > last ? "up" : now < last ? "down" : "same", n: Math.abs(now - last) };
}

/**
 * The change of the median time to first contact against last week, or null when either
 * week has no contact to compare. Fewer hours is faster ("down").
 */
export function hoursChange(now: number | null, last: number | null): { dir: Direction; n: number } | null {
  if (now === null || last === null) return null;
  const diff = Number(formatHours(Math.abs(now - last)).replace(/,/g, ""));
  return { dir: diff === 0 ? "same" : now < last ? "down" : "up", n: Math.abs(now - last) };
}

/**
 * A category's color, by its place in the firm's own list of options (DESIGN.md section
 * 14: the color follows the option, never its rank). "Not given", and an answer outside
 * the list (an option since removed), take the neutral: the six colors are the list's.
 */
export function categoryTone(key: string | null, options: readonly string[]) {
  const place = key === null ? -1 : options.indexOf(key);
  return place < 0 || place > 5 ? "adm-tone-cat-none" : `adm-tone-cat-${place + 1}`;
}
