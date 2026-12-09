import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { adminSupabase } from "@/lib/supabase/admin-server";
import { readAccess } from "./access";

/**
 * The one guard for every admin page, Server Action and route handler
 * (docs/04-ARCHITECTURE.md "Admin"). The proxy checks the same thing early, but it
 * is never the only check: Next.js accepts a Server Action posted to any address,
 * and the proxy runs only for /admin. The database checks again (is_staff_mfa).
 */

/**
 * Pages: the staff member's Supabase client, or a redirect to the sign-in page.
 * Memoised for one request, so the layout and the page share one check.
 */
export const requireStaffPage = cache(async () => {
  const supabase = await adminSupabase();
  const access = await readAccess(supabase);
  if (access.state !== "staff") redirect("/admin/login");
  return { supabase, userId: access.userId };
});

/** Actions and route handlers: the client, or null (the caller answers "unauthorized"). */
export async function staffOrNull() {
  const supabase = await adminSupabase();
  const access = await readAccess(supabase);
  return access.state === "staff" ? { supabase, userId: access.userId } : null;
}
