import { authCode } from "@/lib/admin/auth-errors";
import { AdminNotConfigured } from "@/lib/admin/env";
import { sameOrigin } from "@/lib/admin/origin";
import { adminSupabase } from "@/lib/supabase/admin-server";
import { NO_STORE } from "@/lib/admin/http";

/**
 * POST /admin/logout: ends this session and answers with a full page load of the
 * sign-in page (303). A plain form posts here, so the browser leaves the admin page
 * entirely: nothing of the leads stays in memory (Next.js keeps visited pages hidden
 * in the document for the back button), and it works without JavaScript.
 * Open in every session state (src/lib/admin/routing.ts), so the code screen's
 * "use another account" also lands here.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  // Idle sign-out (L3) posts reason=idle: the sign-in page then says why.
  const form = await request.formData().catch(() => null);
  const notice = form?.get("reason") === "idle" ? "idle" : "signed-out";
  try {
    const supabase = await adminSupabase();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) console.warn(`[admin] sign-out failed (${authCode(error)})`);
  } catch (err) {
    if (!(err instanceof AdminNotConfigured)) console.warn("[admin] sign-out failed (unavailable)");
  }
  // A relative Location: the browser resolves it against the address it used, so it
  // stays on this host behind any proxy (form-action 'self' would refuse another).
  // The cleared session cookie goes with this response (Next.js adds cookies() changes).
  return new Response(null, {
    status: 303,
    headers: { location: `/admin/login?notice=${notice}`, ...NO_STORE },
  });
}
