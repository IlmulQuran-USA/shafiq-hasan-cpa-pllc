import type { CookieOptionsWithName } from "@supabase/ssr";
import { SESSION_MAX_SECONDS } from "./access";

/**
 * The staff session cookie (docs/06-SECURITY.md "Admin").
 * - httpOnly: no script can read it; the admin has no browser Supabase client.
 * - secure: HTTPS only. (The e2e tests reach the admin through an HTTPS proxy, because
 *   WebKit outside macOS never sends a Secure cookie over http.)
 * - sameSite strict: never sent on a request that starts on another site.
 * - path /admin: never sent with a public page, so public pages stay cacheable, and a
 *   Server Action posted to a public address arrives without a session.
 * - 8 hours (owner decision D5, 2026-12-09). @supabase/ssr writes its own 400 days
 *   over cookieOptions.maxAge, so every write goes through adminCookieOptions(). The
 *   cookie's age is only the browser's side: the 8 hours are enforced from the sign-in
 *   time in the token (src/lib/admin/access.ts).
 */
export const ADMIN_COOKIE: CookieOptionsWithName = {
  path: "/admin",
  httpOnly: true,
  secure: true,
  sameSite: "strict",
  maxAge: SESSION_MAX_SECONDS,
};

/** The options @supabase/ssr hands to setAll, with our lifetime (a deletion stays a deletion). */
export function adminCookieOptions<T extends { maxAge?: number }>(options: T): T {
  return { ...options, maxAge: options.maxAge === 0 ? 0 : ADMIN_COOKIE.maxAge };
}
