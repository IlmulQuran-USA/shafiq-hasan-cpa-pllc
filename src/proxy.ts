import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { readAccess, type Access } from "@/lib/admin/access";
import { ADMIN_COOKIE, adminCookieOptions } from "@/lib/admin/cookies";
import { adminCsp, newNonce } from "@/lib/admin/csp";
import { adminEnv } from "@/lib/admin/env";
import { decide, homeTarget } from "@/lib/admin/routing";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Runs for /admin only (docs/00-PERFORMANCE.md §1): a public request never reaches
 * this file, so every public page stays static and served from the CDN.
 *
 * 1. A fresh nonce and the admin CSP (docs/06-SECURITY.md).
 * 2. The staff session: verified with getClaims(), refreshed here and only here (one
 *    refresh per request; a second one elsewhere could trip Supabase's refresh-token
 *    reuse check), and passed on to the page through the request cookies.
 * 3. An early redirect for anyone who is not staff with MFA. Not the only check: every
 *    page, action and route handler runs the same guard (src/lib/admin/guard.ts).
 * 4. Never cached, never indexed.
 */
export async function proxy(request: NextRequest) {
  const nonce = newNonce();
  const https = request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  const csp = adminCsp(nonce, { https });
  const { supabaseUrl, publishableKey } = adminEnv();

  const pending: { name: string; value: string; options: Record<string, unknown> }[] = [];
  let access: Access | "unavailable" = { state: "signed-out" };
  let signOut: (() => Promise<unknown>) | null = null;

  if (supabaseUrl && publishableKey) {
    const supabase = createServerClient<Database>(supabaseUrl, publishableKey, {
      cookieOptions: ADMIN_COOKIE,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value, options } of list) {
            request.cookies.set(name, value);
            pending.push({
              name,
              value,
              options: adminCookieOptions(options as Record<string, unknown> & { maxAge?: number }),
            });
          }
        },
      },
    });
    try {
      access = await readAccess(supabase);
    } catch {
      access = "unavailable";
    }
    signOut = () => supabase.auth.signOut({ scope: "local" });
  }

  let decision = decide(request.nextUrl.pathname, access);
  const home =
    decision.kind === "next" && access !== "unavailable" && access.state === "staff"
      ? homeTarget(request.nextUrl.pathname, request.nextUrl.searchParams)
      : null;
  if (home) decision = { kind: "redirect", to: home };
  if (decision.kind === "redirect" && decision.signOut && signOut) {
    try {
      await signOut();
    } catch {
      // The cookie is cleared below either way.
    }
  }

  let response: NextResponse;
  if (decision.kind === "redirect") {
    response = NextResponse.redirect(new URL(decision.to, request.url), 303);
  } else {
    const headers = new Headers(request.headers);
    headers.set("content-security-policy", csp);
    response = NextResponse.next({ request: { headers } });
  }
  for (const { name, value, options } of pending) response.cookies.set(name, value, options);
  response.headers.set("content-security-policy", csp);
  response.headers.set("cache-control", "private, no-store");
  response.headers.set("x-robots-tag", "noindex, nofollow");
  // same-origin, not no-referrer: with no-referrer browsers send "Origin: null" on some
  // same-site POSTs, and Next.js then refuses the Server Action. Other sites still get
  // no referrer at all.
  response.headers.set("referrer-policy", "same-origin");
  return response;
}

export const config = {
  matcher: ["/admin/:path*"],
};
