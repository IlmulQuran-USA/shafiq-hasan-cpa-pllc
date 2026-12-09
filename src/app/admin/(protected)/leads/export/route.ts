import { csvFileName, leadsCsv } from "@/lib/admin/csv";
import { isStatus } from "@/lib/admin/format";
import { staffOrNull } from "@/lib/admin/guard";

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
    console.warn(`[admin] export failed (${String(error.code ?? "rpc").slice(0, 20)})`);
    return answer(503);
  }

  return new Response(leadsCsv(data ?? []), {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${csvFileName(status)}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

function sameOrigin(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin") return false;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const answer = (status: number) => new Response(null, { status, headers: { "cache-control": "private, no-store" } });
