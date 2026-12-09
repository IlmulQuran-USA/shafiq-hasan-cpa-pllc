import { csvFileName, leadsCsv } from "@/lib/admin/csv";
import { isStatus } from "@/lib/admin/format";
import { staffOrNull } from "@/lib/admin/guard";
import { sameOrigin } from "@/lib/admin/origin";
import { rpcCode } from "@/lib/admin/access";
import { NO_STORE } from "@/lib/admin/http";

/**
 * POST /admin/leads/export: the leads (all, or one status) as a CSV download.
 * - POST only, from this site only: the session cookie is SameSite=Strict, and the
 *   request must also say it comes from the same origin (Sec-Fetch-Site / Origin).
 *   A link, a prefetch or a page on another site cannot start an export.
 * - The guard runs first; admin_export_leads refuses anyone else again and writes the
 *   audit row in the same transaction as the read.
 * - Never cached (private, no-store, also set by the proxy); nothing about the leads is
 *   logged.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return answer(403);

  let staff;
  try {
    staff = await staffOrNull();
  } catch {
    return answer(503);
  }
  if (!staff) return answer(401);

  let status: string | null = null;
  try {
    const form = await request.formData();
    const value = form.get("status");
    status = typeof value === "string" && value !== "" ? value : null;
  } catch {
    return answer(400);
  }
  if (status !== null && !isStatus(status)) return answer(400);

  const { data, error } = await staff.supabase.rpc("admin_export_leads", { p_status: status });
  if (error) {
    console.warn(`[admin] export failed (${rpcCode(error)})`);
    return answer(503);
  }

  return new Response(leadsCsv(data ?? []), {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${csvFileName(status)}"`,
      ...NO_STORE,
      "x-content-type-options": "nosniff",
    },
  });
}

const answer = (status: number) => new Response(null, { status, headers: NO_STORE });
