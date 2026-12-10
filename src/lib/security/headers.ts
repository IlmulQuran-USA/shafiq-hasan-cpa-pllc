import site from "../../../content/site.json";

/*
 * The response headers of next.config.ts (docs/06-SECURITY.md → "Headers" and
 * "CSP, public pages"). They are plain values, read once when the site is built:
 * Vercel's CDN adds them to the cached pages, so they cost no server work
 * (docs/00-PERFORMANCE.md). Imported by next.config.ts and the unit tests only.
 */

/** Cloudflare Turnstile: its script and its frame (the lead forms). */
export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";
/** The Google Maps embed of the Contact page (opened by the visitor, lazy). */
export const MAP_ORIGIN = "https://www.google.com";

/** The origin of a real https link, or null (a TODO marker, "NONE", anything else). */
export function httpsOrigin(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("https://")) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

type FrameLinks = { booking_url: string; map_embed_url: string };

/** The hosts the public pages may show in a frame: Turnstile, the map, the booking page. */
export function frameOrigins(links: FrameLinks = site.links) {
  const found = [TURNSTILE_ORIGIN, MAP_ORIGIN, httpsOrigin(links.map_embed_url), httpsOrigin(links.booking_url)];
  return [...new Set(found.filter((o): o is string => o !== null))];
}

/**
 * The Content Security Policy of every public page. A static header, so there is no
 * nonce: Next.js's inline scripts (the page's own data, different on every page and
 * every build) need 'unsafe-inline'. Accepted risk, with the controls that make up
 * for it, in docs/06-SECURITY.md. 'unsafe-eval' only under `next dev`, never in a build.
 */
export function publicCsp({ dev = false, links = site.links as FrameLinks } = {}) {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${TURNSTILE_ORIGIN}${dev ? " 'unsafe-eval'" : ""}`,
    // Next/image and a few components set style="" attributes; no <style> element is needed.
    "style-src 'self'",
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    `frame-src ${frameOrigins(links).join(" ")}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** Every path except /admin and below, which sends its own nonce policy (src/proxy.ts). */
export const PUBLIC_SOURCE = "/((?!admin(?:/|$)).*)";

/**
 * Sent on every path, the admin included. No Cross-Origin-Opener-Policy: in the
 * WebKit test browser a link from another site into a page that sends it does not
 * load (2026-12-10, docs/06-SECURITY.md → "Headers"), so it cannot be shown to work
 * for Safari visitors; the site opens no popups, so it would protect little.
 */
export const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

/** The headers() list of next.config.ts. */
export function headerRules({ dev = false } = {}) {
  return [
    { source: "/(.*)", headers: securityHeaders },
    { source: PUBLIC_SOURCE, headers: [{ key: "Content-Security-Policy", value: publicCsp({ dev }) }] },
  ];
}
