/**
 * True when a POST to an admin route handler comes from a page of this site
 * (docs/06-SECURITY.md). The session cookie is SameSite=Strict already; this is the
 * second lock, and both headers must agree:
 * - Sec-Fetch-Site must be same-origin. No script can set it, and every current
 *   browser sends it.
 * - Origin must be this host. The admin's Referrer-Policy is same-origin (src/proxy.ts),
 *   so a browser sends the real Origin on a same-origin POST, never "null".
 * A request without either header is refused.
 */
export function sameOrigin(request: Request) {
  return sameOriginHeaders(request.headers);
}

/**
 * The same check for a Server Action, from its request headers (next/headers): Next.js
 * checks the Origin of every Server Action itself; the team and settings actions add
 * this second lock (docs/admin-v2-plan.md D, step 1).
 */
export function sameOriginHeaders(headers: Pick<Headers, "get">) {
  if (headers.get("sec-fetch-site") !== "same-origin") return false;
  const origin = headers.get("origin");
  if (!origin) return false;
  const host = headers.get("x-forwarded-host") || headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
