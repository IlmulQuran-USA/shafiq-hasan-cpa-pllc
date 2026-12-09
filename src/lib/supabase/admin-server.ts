import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { ADMIN_COOKIE, adminCookieOptions } from "@/lib/admin/cookies";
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
 *
 * `await connection()` first: the session code reads the clock (token expiry), and
 * Cache Components must know that this runs per request, never in a prerender.
 */
export async function adminSupabase() {
  await connection();
  const { url, key } = supabaseConfig();
  const store = await cookies();
  return createServerClient<Database>(url, key, {
    cookieOptions: ADMIN_COOKIE,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, adminCookieOptions(options));
        } catch {
          // Server Component: read-only cookies (see above).
        }
      },
    },
  });
}
