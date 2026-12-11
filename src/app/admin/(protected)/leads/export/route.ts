import { csvFileName, leadsCsv } from "@/lib/admin/csv";
import { matchArgs, readLeadsQuery } from "@/lib/admin/leads-query";
import { ownerDownload, rpcData } from "@/lib/admin/owner-download";
import type { Database } from "@/lib/supabase/database.types";

type Lead = Database["public"]["Tables"]["leads"]["Row"];

/**
 * POST /admin/leads/export, owners only (docs/admin-v2-plan.md C7, L2, L4): every lead
 * the list shows for the view, search and filters sent with the dialog (all pages), as a
 * CSV download, with the owner's reason and a fresh code. The fields are read like the
 * list's address (readLeadsQuery): anything unknown is left out. admin_export checks
 * the owner and the code's time again and logs the export (view, filters, whether there
 * was a search but never its words, rows, reason) with the read. The CSV is unchanged.
 * See src/lib/admin/owner-download.ts for the order of the checks.
 */
export async function POST(request: Request) {
  return ownerDownload(request, "export", { reason: true }, async (supabase, form, reason) => {
    const params: Record<string, string> = {};
    for (const key of ["view", "q", "status", "form", "service", "person", "from", "to"]) {
      const v = form.get(key);
      if (typeof v === "string" && v !== "") params[key] = v;
    }
    const q = readLeadsQuery(params);
    const rows = await rpcData(supabase.rpc("admin_export", { p_reason: reason ?? "", ...matchArgs(q) }));
    return { body: leadsCsv((rows ?? []) as unknown as Lead[]), name: csvFileName(q.status) };
  });
}
