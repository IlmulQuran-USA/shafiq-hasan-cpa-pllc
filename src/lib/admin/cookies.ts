import type { CookieOptionsWithName } from "@supabase/ssr";

/**
 * The staff session cookie (docs/06-SECURITY.md "Admin").
 * - httpOnly: no script can read it; the admin has no browser Supabase client.
 * - secure: HTTPS only (browsers also allow it on http://127.0.0.1 for local tests).
 * - sameSite strict: never sent on a request that starts on another site.
 * - path /admin: never sent with a public page, so public pages stay cacheable, and a
 *   Server Action posted to a public address arrives without a session.
 * - 8 hours (owner decision D5, 2026-12-09); the @supabase/ssr default is 400 days.
 */
export const ADMIN_COOKIE: CookieOptionsWithName = {
  path: "/admin",
  httpOnly: true,
  secure: true,
  sameSite: "strict",
  maxAge: 8 * 60 * 60,
};
