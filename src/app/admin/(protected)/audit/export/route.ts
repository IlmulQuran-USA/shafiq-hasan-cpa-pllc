import { readAuditFilters } from "@/lib/admin/audit-query";
import { auditCsv, auditFileName, type AuditCsvRow } from "@/lib/admin/csv";
import { ownerDownload, rpcData } from "@/lib/admin/owner-download";

type Answer = { rows: AuditCsvRow[]; total: number; people: { user_id: string; name: string }[] };

/**
 * POST /admin/audit/export, owners only (docs/admin-v2-plan.md L10): the Audit log's
 * entries for the filters sent with the dialog (person, action, lead, dates), newest
 * first, up to 20,000, as a CSV with the page's own words. A fresh code is asked; no
 * reason. admin_audit_export checks the owner and the code's time again, and writes its
 * "export" row after the read. When more entries match than the file holds, the answer
 * says so (x-audit-rows, x-audit-total) for the dialog to tell the owner.
 */
export async function POST(request: Request) {
  return ownerDownload(request, "audit export", { reason: false }, async (supabase, form) => {
    const fields: Record<string, string> = {};
    for (const key of ["person", "action", "lead", "from", "to"]) {
      const v = form.get(key);
      if (typeof v === "string" && v !== "") fields[key] = v;
    }
    const f = readAuditFilters(fields);
    if (f.from && f.to && f.from > f.to) return "invalid";
    const answer = (await rpcData(
      supabase.rpc("admin_audit_export", {
        p_person: f.person ?? undefined,
        p_action: f.action ?? undefined,
        p_lead: f.lead ?? undefined,
        p_from: f.from ?? undefined,
        p_to: f.to ?? undefined,
      }),
    )) as unknown as Answer | null;
    const rows = answer?.rows ?? [];
    const names = new Map((answer?.people ?? []).map((p) => [p.user_id, p.name]));
    return {
      body: auditCsv(rows, names),
      name: auditFileName(),
      headers: { "x-audit-rows": String(rows.length), "x-audit-total": String(answer?.total ?? rows.length) },
    };
  });
}
