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
  if (request.headers.get("sec-fetch-site") !== "same-origin") return false;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
