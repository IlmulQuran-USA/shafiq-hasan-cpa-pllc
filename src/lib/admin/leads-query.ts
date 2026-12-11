import { isStatus, isUuid, pageParam, type LeadStatus } from "@/lib/admin/format";

/*
 * The Leads table's address: view, search, filters, sort, page and page size
 * (docs/admin-v2-plan.md C4, I). Read strictly: anything unknown falls back to the
 * default, and only known values reach the database (admin_leads checks them again).
 */

export const VIEWS = ["all", "mine", "unassigned", "overdue", "booked_week"] as const;
export type View = (typeof VIEWS)[number];
export const SORTS = ["received", "name", "status", "follow_up", "person"] as const;
export type Sort = (typeof SORTS)[number];
export const SIZES = [10, 20, 30] as const;
export type Size = (typeof SIZES)[number];
export const FORMS = ["contact", "home", "callback"] as const;
export type Form = (typeof FORMS)[number];
export const SEARCH_MAX = 100;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export type LeadsQuery = {
  view: View;
  q: string | null;
  status: LeadStatus | null;
  form: Form | null;
  service: string | null;
  /** A member's id, or "none" for leads given to nobody. */
  person: string | null;
  from: string | null;
  to: string | null;
  sort: Sort;
  dir: "asc" | "desc";
  page: number;
  size: Size;
};

export const DEFAULT_QUERY: LeadsQuery = {
  view: "all",
  q: null,
  status: null,
  form: null,
  service: null,
  person: null,
  from: null,
  to: null,
  sort: "received",
  dir: "desc",
  page: 1,
  size: 20,
};

const one = (v: unknown) => (Array.isArray(v) ? v[0] : v);
const pick = <T extends string | number>(list: readonly T[], v: unknown): T | null =>
  (list as readonly unknown[]).includes(v) ? (v as T) : null;

/** A real calendar day as YYYY-MM-DD (a date field), or nothing. */
export function dayParam(v: unknown) {
  if (typeof v !== "string" || !DAY.test(v)) return null;
  const d = new Date(`${v}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

/** The table's query from the address (Next.js searchParams). */
export function readLeadsQuery(params: Record<string, string | string[] | undefined>): LeadsQuery {
  const get = (k: string) => one(params[k]);
  const text = (k: string, max: number) => {
    const v = get(k);
    if (typeof v !== "string") return null;
    const t = v.trim();
    return t === "" || t.length > max ? null : t;
  };
  const person = get("person");
  const size = Number(get("size"));
  return {
    view: pick(VIEWS, get("view")) ?? "all",
    q: text("q", SEARCH_MAX),
    status: isStatus(get("status")) ? (get("status") as LeadStatus) : null,
    form: pick(FORMS, get("form")),
    service: text("service", 200),
    person: person === "none" || isUuid(person) ? (person as string) : null,
    from: dayParam(get("from")),
    to: dayParam(get("to")),
    sort: pick(SORTS, get("sort")) ?? "received",
    dir: get("dir") === "asc" ? "asc" : get("dir") === "desc" ? "desc" : DEFAULT_QUERY.dir,
    page: Math.min(pageParam(get("page")), 100_000),
    size: pick(SIZES, size) ?? DEFAULT_QUERY.size,
  };
}

/** True when the dates are the wrong way round (refused before anything is read). */
export const badDates = (q: LeadsQuery) => q.from !== null && q.to !== null && q.from > q.to;

/** True when a filter or the search narrows the table (the view is separate). */
export const filtered = (q: LeadsQuery) =>
  Boolean(q.q || q.status || q.form || q.service || q.person || q.from || q.to);

/** The address of the table with `q`, changed by `change`. Default values are left out. */
export function leadsHref(q: LeadsQuery, change: Partial<LeadsQuery> = {}) {
  const next = { ...q, page: 1, ...change };
  const s = new URLSearchParams();
  for (const key of Object.keys(DEFAULT_QUERY) as (keyof LeadsQuery)[]) {
    const v = next[key];
    if (v !== null && v !== DEFAULT_QUERY[key]) s.set(key, String(v));
  }
  const str = s.toString();
  return str ? `/admin/leads?${str}` : "/admin/leads";
}

/** The arguments of admin_leads for this query. */
/** Which leads: the view, search and filters (the list's and the export's, C7). */
export function matchArgs(q: LeadsQuery) {
  return {
    p_search: q.q ?? undefined,
    p_status: q.status ?? undefined,
    p_form: q.form ?? undefined,
    p_service: q.service ?? undefined,
    p_person: q.person && q.person !== "none" ? q.person : undefined,
    p_unassigned: q.person === "none",
    p_from: q.from ?? undefined,
    p_to: q.to ?? undefined,
    p_view: q.view,
  };
}

export function leadsArgs(q: LeadsQuery) {
  return {
    ...matchArgs(q),
    p_sort: q.sort,
    p_dir: q.dir,
    p_page: q.page,
    p_size: q.size,
  };
}

/** A list address to return to after a change: only the Leads table itself. */
export function safeBack(v: unknown) {
  return typeof v === "string" && /^\/admin\/leads(\?[\w%.=&+-]*)?$/.test(v) && v.length <= 600 ? v : "/admin/leads";
}
