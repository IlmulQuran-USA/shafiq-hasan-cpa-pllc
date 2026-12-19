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
  // Admin v3 (supabase/migrations/20261217074955_dashboard_v3.sql): added keys.
  range_cards: { this: Counts; before: Counts };
  before: DashDay[];
  status_days: ({ day: string } & Record<"new" | "contacted" | "booked" | "closed", number>)[];
  contacts: { period: "this" | "before"; received: string; contacted: string | null }[];
  countries: CountryCount[];
  sources_days: { day: string; source: string; visits: number }[];
  pages: { path: string; views: number }[];
  grid: { dow: number; block: number; count: number }[];
  follow_ups: { on: string; count: number }[];
  people_status: ({ id: string; name: string } & Record<"new" | "contacted" | "booked" | "closed", number>)[] | null;
};
export type CountryCount = { country: string; views: number; entries: number; people: number; leads: number };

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

/** The number of category colors (DESIGN.md section 14); a ninth thing is "Other", grey. */
export const CATEGORY_COLORS = 8;

/**
 * A category's color, by its place in the firm's own list of options (DESIGN.md section
 * 14: the color follows the option, never its rank). "Not given", an answer outside the
 * list (an option since removed) and a ninth option take the neutral grey.
 */
/**
 * The rows of "By service" and "How they heard" (admin polish 2, item 5): every option of
 * the firm's list, not only those with leads. First the options with leads as before:
 * largest first, the firm's catch-all (the last of its list, "Other") and "Not given"
 * (key null) last, ties in the firm's order; then the options with none, at 0, in the
 * firm's order. A key the list no longer has stays among those with leads.
 */
export function optionRows(list: readonly Keyed[], options: readonly string[]): Keyed[] {
  const withLeads = list.filter((k) => k.count > 0);
  const group = (k: Keyed) => (k.key === null ? 2 : k.key === options.at(-1) ? 1 : 0);
  const place = (k: Keyed) => (k.key !== null && options.includes(k.key) ? options.indexOf(k.key) : options.length);
  const ordered = [...withLeads].sort((x, y) => group(x) - group(y) || y.count - x.count || place(x) - place(y));
  const none = options.filter((o) => !withLeads.some((k) => k.key === o)).map((o) => ({ key: o, count: 0 }));
  return [...ordered, ...none];
}

export function categoryTone(key: string | null, options: readonly string[]) {
  const place = key === null ? -1 : options.indexOf(key);
  return place < 0 || place >= CATEGORY_COLORS ? "adm-tone-cat-none" : `adm-tone-cat-${place + 1}`;
}

// ── Admin v3: the new panels (docs/admin-v3-plan.md section 2) ─────────────────────

/**
 * The visit sources in at most five groups, in this fixed order (each keeps its color):
 * search engines, social sites, typed or bookmarked, other sites, and the rest.
 */
export const SOURCE_GROUPS = ["search", "social", "direct", "sites", "other"] as const;
export type SourceGroup = (typeof SOURCE_GROUPS)[number];
const GROUP_OF: Record<string, SourceGroup> = {
  google: "search",
  bing: "search",
  duckduckgo: "search",
  yahoo: "search",
  facebook: "social",
  instagram: "social",
  linkedin: "social",
  x: "social",
  youtube: "social",
  direct: "direct",
  "other-site": "sites",
};
export const sourceGroup = (source: string): SourceGroup => GROUP_OF[source] ?? "other";
/** A group's color class: categories 1 to 4, and "the rest" grey. */
export const groupTone = (g: SourceGroup) => (g === "other" ? "adm-tone-cat-none" : `adm-tone-cat-${SOURCE_GROUPS.indexOf(g) + 1}`);

/** Visits a day by source group, one row a day of the range (days with none are 0). */
export function visitsByGroup(days: DashDay[], rows: DashAnswer["sources_days"]) {
  const byDay = new Map(days.map((d) => [d.day, Object.fromEntries(SOURCE_GROUPS.map((g) => [g, 0])) as Record<SourceGroup, number>]));
  for (const r of rows) {
    const day = byDay.get(r.day);
    if (day) day[sourceGroup(r.source)] += r.visits;
  }
  return days.map((d) => ({ day: d.day, ...byDay.get(d.day)! }));
}

/** Time to first contact (L5) over the range and the period before, as firstContact does by week. */
export function firstContactRange(rows: DashAnswer["contacts"], cal: OfficeCalendar = FIRM_CALENDAR) {
  return firstContact(
    rows.map((r) => ({ week: r.period === "this" ? "this" : "last", received: r.received, contacted: r.contacted })),
    cal,
  );
}

/**
 * The three goals, each a share with its two counts (null when there is nothing to
 * divide by): replied within one business day (8 office hours, the rule of "Needs
 * attention"), of the range's leads that had a first contact; leads that booked (now
 * Booked, or Closed as a client), of the range's leads; closed leads that became clients.
 * Read from where each lead is now: the database keeps no history of a lead's status.
 */
export function goals(a: DashAnswer, cal: OfficeCalendar = FIRM_CALENDAR) {
  const contacted = a.contacts.filter((r) => r.period === "this" && r.contacted !== null);
  const inTime = contacted.filter(
    (r) => officeMsBetween(new Date(r.received), new Date(r.contacted!), cal) <= BUSINESS_DAY_MS,
  ).length;
  const c = a.range_cards.this;
  const share = (part: number, whole: number) => ({ part, whole, share: whole > 0 ? part / whole : null });
  return {
    replied: share(inTime, contacted.length),
    booked: share(c.booked + c.clients, c.total),
    clients: share(c.clients, c.closed),
  };
}

/** The first day on which the counter recorded a visit, in the days given (oldest first); null when none. */
export function countingSince(days: DashDay[]): string | null {
  return days.find((d) => d.visits > 0 || d.people > 0)?.day ?? null;
}

/** A period's leads and visitors over the days the counter was on. `partial`: it began inside the period. */
export function sinceCounting(period: DashDay[], since: string | null) {
  const counted = since === null ? [] : period.filter((d) => d.day >= since);
  return {
    leads: counted.reduce((s, d) => s + d.leads, 0),
    people: counted.reduce((s, d) => s + d.people, 0),
    visits: counted.reduce((s, d) => s + d.visits, 0),
    days: counted.length,
    partial: counted.length > 0 && counted.length < period.length,
  };
}

/**
 * The range and the period before, each over the days the counter was on (the counter
 * was turned on 2026-12-17: a period that began before it would compare all its leads with
 * a few days' visitors). `a.before` and `a.days` are oldest first.
 */
export function countedPeriods(a: Pick<DashAnswer, "days" | "before">) {
  const since = countingSince([...a.before, ...a.days]);
  return { since, now: sinceCounting(a.days, since), before: sinceCounting(a.before, since) };
}

/**
 * From visit to client: each step with its number and its share of the step before.
 * Contacted is every lead past New (Contacted, Booked or Closed); Booked is Booked or
 * Closed as a client; a client is Closed as a client. Visitors only while the counter is on.
 * When the counter began inside the range, Leads has no share of Visitors (the leads of
 * the whole range against a few days' visitors would mislead); the other steps are as ever.
 */
export function funnel(a: DashAnswer, withVisitors: boolean) {
  const c = a.range_cards.this;
  const visitors = a.days.reduce((s, d) => s + d.people, 0);
  const partial = withVisitors && countedPeriods(a).now.partial;
  const steps = [
    ...(withVisitors ? [{ key: "visitors" as const, value: visitors }] : []),
    { key: "leads" as const, value: c.total },
    { key: "contacted" as const, value: c.contacted + c.booked + c.closed },
    { key: "booked" as const, value: c.booked + c.clients },
    { key: "clients" as const, value: c.clients },
  ];
  return steps.map((s, i) => ({
    ...s,
    ofBefore:
      i === 0 || (partial && s.key === "leads")
        ? null
        : steps[i - 1].value > 0
          ? s.value / steps[i - 1].value
          : null,
  }));
}

export const UNKNOWN_COUNTRY = "ZZ";
/** How many countries the list names before "Other" and "Unknown". */
export const TOP_COUNTRIES = 8;

/**
 * The country rows: the eight with most visitors (then views, then leads), then "Other"
 * (the rest added up) when there is any, then "Unknown" (ZZ) always last when it has any.
 */
export function countryRows(list: CountryCount[]) {
  const known = list
    .filter((c) => c.country !== UNKNOWN_COUNTRY)
    .sort((x, y) => y.people - x.people || y.views - x.views || y.leads - x.leads || x.country.localeCompare(y.country));
  const rest = known.slice(TOP_COUNTRIES);
  const add = (rows: CountryCount[], country: string): CountryCount =>
    rows.reduce(
      (s, r) => ({
        country,
        views: s.views + r.views,
        entries: s.entries + r.entries,
        people: s.people + r.people,
        leads: s.leads + r.leads,
      }),
      { country, views: 0, entries: 0, people: 0, leads: 0 },
    );
  const unknown = list.filter((c) => c.country === UNKNOWN_COUNTRY);
  return [
    ...known.slice(0, TOP_COUNTRIES),
    ...(rest.length > 0 ? [add(rest, "other")] : []),
    ...(unknown.length > 0 ? [add(unknown, UNKNOWN_COUNTRY)] : []),
  ];
}

/** The seven steps of the blue scale (DESIGN.md section 14); 0 is "none". */
export const SEQ_STEPS = 7;
/** A value's step of the blue scale, 1 (lightest) to 7, against the largest; 0 for none. */
export function seqStep(value: number, max: number) {
  if (value <= 0 || max <= 0) return 0;
  return Math.min(SEQ_STEPS, Math.max(1, Math.ceil((value / max) * SEQ_STEPS)));
}

/** The map's steps: the blue scale's 3 to 7 (the two faintest are too pale on a map). */
export const MAP_STEPS = [3, 4, 5, 6, 7] as const;
/**
 * A country's step on the map: 0 for no visits, else 3 to 7 by the square root of its
 * share of the busiest country. Visits are very uneven (one country often has most of
 * them), so on a straight scale nearly every other country would land on the faintest
 * step; the square root spreads them out, and even one visit gets a clear blue.
 */
export function mapStep(value: number, max: number) {
  if (value <= 0 || max <= 0) return 0;
  const k = Math.min(5, Math.max(1, Math.ceil(Math.sqrt(value / max) * 5)));
  return MAP_STEPS[k - 1];
}

/**
 * A heat-grid square's step: six of the blue scale's seven (1, 2, 3, 5, 6, 7), as its
 * number is written in it and neither ink reaches 4.5:1 on step 4.
 */
export function heatStep(value: number, max: number) {
  if (value <= 0 || max <= 0) return 0;
  const k = Math.min(6, Math.max(1, Math.ceil((value / max) * 6)));
  return k <= 3 ? k : k + 1;
}

/** The Leads list for the follow-ups: open leads sorted by follow-up date, soonest first. */
export const followUpsHref = () => leadsHref(DEFAULT_QUERY, { sort: "follow_up", dir: "asc" });
