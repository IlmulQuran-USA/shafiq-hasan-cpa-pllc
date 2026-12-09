import { describe, expect, it } from "vitest";
import { adminCsp, newNonce } from "@/lib/admin/csp";
import { config } from "@/proxy";

describe("admin CSP (docs/06-SECURITY.md)", () => {
  const policy = adminCsp("abc123==", { dev: false });

  it("allows scripts and styles only with the nonce: no unsafe-inline, no unsafe-eval in a build", () => {
    expect(policy).toContain("script-src 'self' 'nonce-abc123==' 'strict-dynamic'");
    expect(policy).toContain("style-src 'self' 'nonce-abc123=='");
    expect(policy).not.toContain("unsafe-inline");
    expect(policy).not.toContain("unsafe-eval");
  });

  it("blocks framing, plugins, base and foreign form targets", () => {
    for (const d of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "default-src 'self'"]) {
      expect(policy).toContain(d);
    }
  });

  it("upgrade-insecure-requests over HTTPS (the default, and every production request); not on a plain http test server", () => {
    expect(policy.split("; ")).toContain("upgrade-insecure-requests");
    expect(adminCsp("n", { https: true }).split("; ")).toContain("upgrade-insecure-requests");
    expect(adminCsp("n", { https: false })).not.toContain("upgrade-insecure-requests");
  });

  it("allows only Cloudflare Turnstile as an outside host", () => {
    const hosts = policy.match(/https?:\/\/[^\s;]+/g) ?? [];
    expect([...new Set(hosts)]).toEqual(["https://challenges.cloudflare.com"]);
  });

  it("the default follows NODE_ENV, which every build sets to production", () => {
    expect(process.env.NODE_ENV).not.toBe("development");
    expect(adminCsp("n")).not.toContain("unsafe-eval");
    expect(adminCsp("n", { dev: true })).toContain("'unsafe-eval'");
  });

  it("a fresh 128-bit nonce each time", () => {
    const a = newNonce();
    expect(atob(a)).toHaveLength(16);
    expect(newNonce()).not.toBe(a);
  });

  it("the proxy is limited to /admin", () => {
    expect(config.matcher).toEqual(["/admin/:path*"]);
  });
});
