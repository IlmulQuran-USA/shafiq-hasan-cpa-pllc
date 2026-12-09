import { describe, expect, it } from "vitest";
import site from "../../../content/site.json";
import {
  frameOrigins,
  headerRules,
  httpsOrigin,
  MAP_ORIGIN,
  PUBLIC_SOURCE,
  publicCsp,
  securityHeaders,
  TURNSTILE_ORIGIN,
} from "@/lib/security/headers";

const directives = (csp: string) => new Map(csp.split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)]));
// next.config `source` patterns are path-to-regexp; this one is a single regex group.
const publicPath = new RegExp(`^${PUBLIC_SOURCE}$`);
const TODO_LINKS = { booking_url: "{{TODO: Online booking link}}", map_embed_url: "{{TODO: map}}" };

describe("public CSP (docs/06-SECURITY.md)", () => {
  it("is exactly the approved policy for a build", () => {
    expect(publicCsp({ links: TODO_LINKS })).toBe(
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
        "style-src 'self'",
        "style-src-attr 'unsafe-inline'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "frame-src https://challenges.cloudflare.com https://www.google.com",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ].join("; "),
    );
  });

  it("never allows eval in a build; only under next dev", () => {
    expect(publicCsp()).not.toContain("unsafe-eval");
    expect(publicCsp({ dev: true })).toContain("'unsafe-eval'");
    expect(headerRules()[1].headers[0].value).not.toContain("unsafe-eval");
  });

  it("allows no script host but the site and Turnstile, and no <style> element", () => {
    const d = directives(publicCsp());
    expect(d.get("script-src")).toEqual(["'self'", "'unsafe-inline'", TURNSTILE_ORIGIN]);
    expect(d.get("style-src")).toEqual(["'self'"]);
    expect(d.get("connect-src")).toEqual(["'self'"]);
    expect(d.get("img-src")).toEqual(["'self'", "data:"]);
    expect(d.has("upgrade-insecure-requests")).toBe(false);
  });

  it("frames Turnstile and the map always, the booking page once its link is real", () => {
    expect(frameOrigins(TODO_LINKS)).toEqual([TURNSTILE_ORIGIN, MAP_ORIGIN]);
    expect(frameOrigins({ booking_url: "https://calendly.com/firm/consult", map_embed_url: "https://www.google.com/maps/embed?pb=x" })).toEqual([
      TURNSTILE_ORIGIN,
      MAP_ORIGIN,
      "https://calendly.com",
    ]);
    expect(frameOrigins({ booking_url: "https://calendar.google.com/calendar/appointments/x", map_embed_url: "NONE" })).toContain(
      "https://calendar.google.com",
    );
    expect(httpsOrigin("http://calendly.com/x")).toBeNull();
    expect(httpsOrigin("javascript:alert(1)")).toBeNull();
  });

  it("allows the frame host of every link the content files hold today", () => {
    const frameSrc = directives(publicCsp()).get("frame-src") ?? [];
    for (const link of [site.links.booking_url, site.links.map_embed_url]) {
      const origin = httpsOrigin(link);
      if (origin) expect(frameSrc).toContain(origin);
    }
  });
});

describe("where the headers go", () => {
  it("sends the public CSP everywhere but /admin", () => {
    for (const p of ["/", "/contact", "/services/tax", "/administrator", "/admin-help", "/_next/static/x.js"]) {
      expect(publicPath.test(p), p).toBe(true);
    }
    for (const p of ["/admin", "/admin/", "/admin/login", "/admin/leads/123"]) expect(publicPath.test(p), p).toBe(false);
  });

  it("sends the other security headers on every path, with no framing at all", () => {
    expect(headerRules()[0]).toEqual({ source: "/(.*)", headers: securityHeaders });
    expect(Object.fromEntries(securityHeaders.map((h) => [h.key, h.value]))).toEqual({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      "Strict-Transport-Security": "max-age=31536000",
      "Cross-Origin-Opener-Policy": "same-origin",
    });
  });
});
