import { fill, type LeadStatus } from "@/lib/admin/format";
import { adminText } from "@/lib/admin/text";

const t = adminText.audit;
const statusText = adminText.statuses as Record<LeadStatus, string>;
const roleText = adminText.header.roles as Record<string, string>;

export type AuditDetail = {
  from?: string;
  to?: string;
  rows?: number;
  page?: number;
  status?: string | null;
  person?: string;
  role?: string;
  type?: string;
  by?: string | null;
} | null;

/** Names of the firm's people by user id (the owner's Audit log has them; elsewhere none). */
export type Names = ReadonlyMap<string, string>;

/**
 * The "Detail" cell of one log row: "New to Booked", "Contacted, 1 row", "page 2",
 * "Staff Two: Staff to Owner". Empty when the row has nothing more to say. A person
 * whose name is unknown here is left out rather than shown as an id.
 */
export function auditDetail(action: string, detail: AuditDetail, names: Names = new Map()) {
  if (!detail) return "";
  if (action === "status_changed" && detail.from && detail.to) {
    return fill(t.status_detail, {
      from: statusText[detail.from as LeadStatus] ?? detail.from,
      to: statusText[detail.to as LeadStatus] ?? detail.to,
    });
  }
  const filter = detail.status ? `${statusText[detail.status as LeadStatus] ?? detail.status}, ` : "";
  if (action === "export" && typeof detail.rows === "number") {
    return filter + (detail.rows === 1 ? t.export_detail_one : fill(t.export_detail, { rows: detail.rows }));
  }
  if (
    (action === "view_list" || action === "view_audit" || action === "view_activity") &&
    typeof detail.page === "number"
  ) {
    return filter + fill(t.list_detail, { page: detail.page });
  }
  const person = detail.person ? names.get(detail.person) : undefined;
  if (action === "role_changed" && detail.from && detail.to) {
    const roles = { from: roleText[detail.from] ?? detail.from, to: roleText[detail.to] ?? detail.to };
    return person ? fill(t.role_detail, { person, ...roles }) : fill(t.status_detail, roles);
  }
  if ((action === "member_added" || action === "member_removed") && person) {
    return fill(t.person_detail, { person });
  }
  if (action === "mfa_enrolled" || action === "mfa_removed" || action === "password_changed") {
    const what = action === "password_changed" ? "" : t.factor_detail;
    if (!("by" in detail)) return what;
    const by = fill(t.by_detail, { person: (detail.by && names.get(detail.by)) || t.someone });
    return what ? `${what}, ${by}` : by;
  }
  return "";
}
