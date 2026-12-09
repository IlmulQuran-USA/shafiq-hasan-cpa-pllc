import { fill, type LeadStatus } from "@/lib/admin/format";
import { adminText } from "@/lib/admin/text";

const t = adminText.audit;
const statusText = adminText.statuses as Record<LeadStatus, string>;

export type AuditDetail = { from?: string; to?: string; rows?: number; page?: number; status?: string | null } | null;

/**
 * The "Detail" cell of one audit log row: "New to Booked", "Contacted, 1 row",
 * "page 2". Empty when the row has nothing more to say.
 */
export function auditDetail(action: string, detail: AuditDetail) {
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
  if ((action === "view_list" || action === "view_audit") && typeof detail.page === "number") {
    return filter + fill(t.list_detail, { page: detail.page });
  }
  return "";
}
