import { formatDay } from "@/lib/admin/dates";
import { fill, formatWhen, type LeadStatus } from "@/lib/admin/format";
import { adminText } from "@/lib/admin/text";

const t = adminText.audit;
const statusText = adminText.statuses as Record<LeadStatus, string>;
const roleText = adminText.header.roles as Record<string, string>;
const outcomeText = adminText.outcomes as Record<string, string>;
const kindText = adminText.lead.kinds as Record<string, string>;
const formText = adminText.forms as Record<string, string>;
const ruleText = adminText.settings.firm.rules as Record<string, string>;
const retentionText = adminText.settings.retention.rules as Record<
  string,
  string
>;

/** "deleted" by the retention rule (P4): the daily job's delete, with no person. */
export const isRetentionDelete = (action: string, detail: AuditDetail) =>
  action === "deleted" && detail?.reason === "retention";

export type AuditDetail = {
  from?: string | null;
  to?: string | null;
  rows?: number;
  page?: number;
  status?: string | null;
  person?: string;
  role?: string;
  type?: string;
  by?: string | null;
  cause?: string;
  outcome?: string;
  kind?: string;
  count?: number;
  /** Stage 4: a delete's form, received date, reason and notes; an export's reason. */
  form?: string;
  received_at?: string;
  reason?: string | null;
  notes?: number;
  /** Stage 8: the entry and note numbers asked for under "Compare a fingerprint". */
  fingerprint?: { entry?: number; note?: number };
  /** An export's view (all, mine, ...); the filters sit beside it, as on the list. */
  view?: string;
  search?: boolean;
  /** Stage 5, the team: an invitation's address, a resend, a withdrawal, the factors reset, an Auth answer. */
  email?: string;
  resend?: boolean;
  withdrawn?: boolean;
  factors?: number;
  ok?: boolean;
  code?: string;
} | null;

/** Names of the firm's people by user id (the owner's Audit log has them; elsewhere none). */
export type Names = ReadonlyMap<string, string>;

/**
 * The "Detail" cell of one log row: "New to Booked", "Contacted, 1 row", "page 2",
 * "Staff Two: Staff to Owner". Empty when the row has nothing more to say. A person
 * whose name is unknown here is left out rather than shown as an id.
 */
export function auditDetail(
  action: string,
  detail: AuditDetail,
  names: Names = new Map(),
) {
  if (!detail) return "";
  if (action === "status_changed" && detail.from && detail.to) {
    const change = fill(t.status_detail, {
      from: statusText[detail.from as LeadStatus] ?? detail.from,
      to: statusText[detail.to as LeadStatus] ?? detail.to,
    });
    return detail.cause === "first_contact"
      ? fill(t.first_contact, { change })
      : change;
  }
  // Stage 3: the work on a lead. Only current members' names are passed in; anyone else
  // was a member once (a lead is given only to a current member).
  if (action === "assigned" && "to" in detail) {
    const who = (id: string | null | undefined) =>
      id ? (names.get(id) ?? t.former_member) : t.no_one;
    return fill(t.assign_detail, {
      from: who(detail.from),
      to: who(detail.to),
    });
  }
  if (action === "follow_up_set" && "to" in detail) {
    const day = (d: string | null | undefined) =>
      d ? formatDay(d) : t.no_date;
    // A first date reads as the date alone ("Dec 14, 2026"), not "no date to Dec 14, 2026".
    if (!detail.from && detail.to) return day(detail.to);
    return fill(t.status_detail, {
      from: day(detail.from),
      to: day(detail.to),
    });
  }
  if (action === "closed" && detail.outcome)
    return outcomeText[detail.outcome] ?? detail.outcome;
  if ((action === "contact_logged" || action === "note_added") && detail.kind) {
    return kindText[detail.kind] ?? detail.kind;
  }
  if (action === "bulk_changed" && typeof detail.count === "number") {
    return detail.count === 1
      ? t.bulk_detail_one
      : fill(t.bulk_detail, { n: detail.count });
  }
  // Stage 4 (C6): which lead it was, and why; never a name or contact detail (there is none).
  if (action === "deleted" && detail.form && detail.received_at) {
    const lead = {
      form: formText[detail.form] ?? detail.form,
      received: formatWhen(detail.received_at),
      reason: detail.reason ?? "",
    };
    const said = isRetentionDelete(action, detail)
      ? fill(t.delete_detail_retention, lead)
      : detail.reason
        ? fill(t.delete_detail, lead)
        : fill(t.delete_detail_outside, lead);
    const notes =
      typeof detail.notes === "number" && detail.notes > 0 ? detail.notes : 0;
    if (!notes) return said;
    return `${said}. ${notes === 1 ? t.delete_notes_one : fill(t.delete_notes_many, { n: notes })}`;
  }
  const filter = detail.status
    ? `${statusText[detail.status as LeadStatus] ?? detail.status}, `
    : "";
  const rows = (n: number) =>
    n === 1 ? t.export_detail_one : fill(t.export_detail, { rows: n });
  if (action === "export" && typeof detail.rows === "number") {
    return (
      filter +
      rows(detail.rows) +
      (detail.reason
        ? `. ${fill(t.export_reason, { reason: detail.reason })}`
        : "")
    );
  }
  // Stage 4 (L10): the Audit log's own file; the action says what it was.
  if (action === "audit_downloaded" && typeof detail.rows === "number")
    return rows(detail.rows);
  if (action === "view_audit" && detail.fingerprint) {
    const { entry, note } = detail.fingerprint;
    if (typeof entry === "number" && typeof note === "number")
      return fill(t.fingerprint_both_detail, { entry, note });
    if (typeof entry === "number")
      return fill(t.fingerprint_entry_detail, { entry });
    if (typeof note === "number")
      return fill(t.fingerprint_note_detail, { note });
  }
  if (
    (action === "view_list" ||
      action === "view_audit" ||
      action === "view_activity") &&
    typeof detail.page === "number"
  ) {
    return filter + fill(t.list_detail, { page: detail.page });
  }
  const person = detail.person ? names.get(detail.person) : undefined;
  if (action === "role_changed" && detail.from && detail.to) {
    const roles = {
      from: roleText[detail.from] ?? detail.from,
      to: roleText[detail.to] ?? detail.to,
    };
    return person
      ? fill(t.role_detail, { person, ...roles })
      : fill(t.status_detail, roles);
  }
  // Stage 5 (C8, C10): the team and the firm's sign-in rule.
  const roleOf = (r: string) => roleText[r] ?? r;
  if (action === "member_invited" && detail.email && detail.role) {
    return fill(detail.resend ? t.invite_again_detail : t.invite_detail, {
      email: detail.email,
      role: roleOf(detail.role),
    });
  }
  if (action === "member_restored" && person && detail.role) {
    return fill(t.member_role_detail, { person, role: roleOf(detail.role) });
  }
  if (
    action === "member_removed" &&
    person &&
    (detail.withdrawn || detail.reason)
  ) {
    return detail.withdrawn
      ? fill(t.withdrawn_detail, { person })
      : fill(t.removed_detail, { person, reason: detail.reason ?? "" });
  }
  if (action === "mfa_reset" && person) {
    const n = typeof detail.factors === "number" ? detail.factors : 0;
    return fill(n === 1 ? t.reset_detail : t.reset_detail_many, { person, n });
  }
  // Stage 6: the period the Visitors page showed.
  if (action === "view_visitors" && detail.from && detail.to) {
    return fill(t.visitors_detail, {
      from: formatDay(detail.from),
      to: formatDay(detail.to),
    });
  }
  if (action === "mfa_policy_changed" && detail.from && detail.to) {
    return fill(t.policy_detail, {
      from: ruleText[detail.from] ?? detail.from,
      to: ruleText[detail.to] ?? detail.to,
    });
  }
  // After v2 (P4): months, or null for off.
  // The rule's change is stored as months (numbers), or null for off.
  if (action === "retention_changed" && "from" in detail && "to" in detail) {
    const change = detail as unknown as {
      from: number | null;
      to: number | null;
    };
    const months = (m: number | null) =>
      m == null ? t.retention_off : (retentionText[String(m)] ?? String(m));
    return fill(t.retention_detail, {
      from: months(change.from),
      to: months(change.to),
    });
  }
  if (
    (action === "sign_in_blocked" || action === "sign_in_unblocked") &&
    person
  ) {
    return detail.ok === false
      ? fill(t.sign_in_failed_detail, { person, code: detail.code ?? "" })
      : fill(t.sign_in_ok_detail, { person });
  }
  if ((action === "member_added" || action === "member_removed") && person) {
    return fill(t.person_detail, { person });
  }
  if (
    action === "mfa_enrolled" ||
    action === "mfa_removed" ||
    action === "password_changed"
  ) {
    const what = action === "password_changed" ? "" : t.factor_detail;
    if (!("by" in detail)) return what;
    const by = fill(t.by_detail, {
      person: (detail.by && names.get(detail.by)) || t.someone,
    });
    return what ? `${what}, ${by}` : by;
  }
  return "";
}
