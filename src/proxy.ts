import { NextResponse, type NextRequest } from "next/server";
import { adminCsp, newNonce } from "@/lib/admin/csp";

/**
 * Runs for /admin only (docs/00-PERFORMANCE.md §1): a public request never reaches
 * this file, so every public page stays static and served from the CDN.
 */
export function proxy(request: NextRequest) {
  const nonce = newNonce();
  const csp = adminCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("content-security-policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("content-security-policy", csp);
  response.headers.set("cache-control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
