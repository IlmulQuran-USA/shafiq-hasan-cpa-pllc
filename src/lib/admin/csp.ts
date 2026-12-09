/**
 * Content Security Policy for /admin (docs/06-SECURITY.md "CSP, /admin").
 *
 * A fresh nonce per request, set by src/proxy.ts. Next.js reads the nonce from the
 * request's CSP header and puts it on every script it renders, so the admin runs
 * without 'unsafe-inline'. Public pages are static and get their own policy from
 * next.config.ts (Phase 6); this one never applies to them.
 *
 * `'unsafe-eval'` is added only under `next dev` (React's dev tools need it).
 * `process.env.NODE_ENV` is replaced by the literal "production" in every build,
 * so a deployed site can never get it; tests/unit/admin/csp.test.ts checks this.
 *
 * `upgrade-insecure-requests` is in every policy sent over HTTPS, which is every
 * request in production (Vercel serves only HTTPS). It is left out only for a plain
 * http:// request, the local test server at http://127.0.0.1, where it would turn
 * every asset address into an https:// one that does not exist and break the page.
 */
const TURNSTILE = "https://challenges.cloudflare.com";

export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

export function adminCsp(
  nonce: string,
  { https = true, dev = process.env.NODE_ENV === "development" }: { https?: boolean; dev?: boolean } = {},
): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    // data: for the QR code of the MFA set-up (an SVG data URL from Supabase).
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    // The admin sign-in's Turnstile widget (an iframe from Cloudflare).
    `frame-src ${TURNSTILE}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}
