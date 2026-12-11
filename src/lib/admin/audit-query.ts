import { isUuid } from "./format";
import { adminText } from "./text";

/*
 * The Audit log's filters (person, action, lead, dates in Central time), read the same
 * way by the page and by its CSV download (docs/admin-v2-plan.md C5, L10). A value that
 * is not one of the expected kind is left out, as if not given.
 */

export type AuditFilters = {
  person: string | null;
  action: string | null;
  lead: string | null;
  from: string | null;
  to: string | null;
};

/** Every action the log knows, in the order of content/admin.json (the filter lists them all). */
export const AUDIT_ACTIONS = Object.keys(adminText.actions);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const one = (v: unknown) => (Array.isArray(v) ? v[0] : v);

/** A real calendar day as YYYY-MM-DD (the form's date fields), or nothing. */
export function auditDay(v: unknown) {
  if (typeof v !== "string" || !DAY.test(v)) return null;
  const d = new Date(`${v}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

export function readAuditFilters(params: Record<string, string | string[] | undefined>): AuditFilters {
  const action = one(params.action);
  return {
    person: isUuid(one(params.person)) ? (one(params.person) as string) : null,
    action: typeof action === "string" && AUDIT_ACTIONS.includes(action) ? action : null,
    lead: isUuid(one(params.lead)) ? (one(params.lead) as string) : null,
    from: auditDay(one(params.from)),
    to: auditDay(one(params.to)),
  };
}

/** The filters as the page's query (without the page number when it is 1). */
export function auditQuery(f: AuditFilters, page = 1) {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(f)) if (value) q.set(key, value);
  if (page > 1) q.set("page", String(page));
  return q.toString();
}

export function auditHref(f: AuditFilters, page = 1) {
  const s = auditQuery(f, page);
  return s ? `/admin/audit?${s}` : "/admin/audit";
}
