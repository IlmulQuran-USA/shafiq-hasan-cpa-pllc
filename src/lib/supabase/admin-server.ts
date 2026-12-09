import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { ADMIN_COOKIE } from "@/lib/admin/cookies";
import { supabaseConfig } from "@/lib/admin/env";
import type { Database } from "./database.types";

/**
 * Supabase for admin pages, Server Actions and route handlers: the publishable key and
 * the staff member's own session cookie, so every query runs under RLS as that user.
 * The secret key is never used here (it belongs to submitLead only).
 *
 * In a Server Component cookies cannot be written; the proxy has already refreshed
 * the session for this request, so nothing is lost. Actions and route handlers can
 * write them (sign-in, sign-out, MFA).
 */
export async function adminSupabase() {
  const { url, key } = supabaseConfig();
  const store = await cookies();
  return createServerClient<Database>(url, key, {
    cookieOptions: ADMIN_COOKIE,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Server Component: read-only cookies (see above).
        }
      },
    },
  });
}
