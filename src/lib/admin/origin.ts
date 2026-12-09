/**
 * True when a POST to an admin route handler comes from a page of this site. The
 * session cookie is SameSite=Strict already; this is the second lock.
 * - A browser that sends Sec-Fetch-Site (every current one, over HTTPS) is believed:
 *   no script can set that header. It must say same-origin.
 * - Otherwise the Origin must be this host. The admin's Referrer-Policy is no-referrer,
 *   so a browser may send "Origin: null" on a form POST; with Sec-Fetch-Site present
 *   that does not matter, and without it the request is refused.
 */
export function sameOrigin(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null) return site === "same-origin";
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
