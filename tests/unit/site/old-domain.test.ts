import { unstable_getResponseFromNextConfig as respond } from "next/experimental/testing/server";
import { describe, expect, it, vi } from "vitest";
import site from "../../../content/site.json";
import nextConfig from "../../../next.config";

/*
 * The old domain (the owner's decision, 2026-12-16; docs/runbooks/launch.md): every address
 * on shafiqhasancpa.com and www.shafiqhasancpa.com ends on the same address on the new
 * domain with one 301, the query kept; an old .php address goes straight to its new page.
 * Any other host (the new domain, dev.shafiqhasancpa.com, a preview) is left alone.
 *
 * Next.js's own helper runs next.config.ts's rules for one request, the Host taken from the
 * address. tests/e2e/redirects.spec.ts checks the same against the running server.
 */

// Each answer loads next.config.ts's rules again (about 20 ms); one test asks a few hundred
// times. More time per test, not fewer checks.
vi.setConfig({ testTimeout: 60_000 });

const NEW = "https://www.shcpausa.com";
const OLD_HOSTS = ["shafiqhasancpa.com", "www.shafiqhasancpa.com"];
/** Hosts that must never be redirected to the new domain. */
const OTHER_HOSTS = [
  "www.shcpausa.com",
  "shcpausa.com",
  "dev.shafiqhasancpa.com",
  "shafiq-hasan-cpa.vercel.app",
  "xshafiqhasancpa.com",
  "shafiqhasancpa.com.evil.test",
  "www.shafiqhasancpa.co",
];

async function answer(url: string) {
  const res = await respond({ url, nextConfig });
  return { status: res.status, location: res.headers.get("location") };
}

type Rule = { source: string; destination: string; has?: unknown[] };
const rules = async () => ((await nextConfig.redirects?.()) ?? []) as Rule[];

describe("the new domain is the one in site.json", () => {
  it("site.domain is https://www.shcpausa.com", () => {
    expect(site.site.domain).toBe(NEW);
  });
});

describe("the old domain: one permanent redirect to the same address on the new domain", () => {
  it.each(OLD_HOSTS)(
    "%s: pages, the admin, forms' pages, the counter, the job and the files all leave",
    async (host) => {
      for (const path of [
        "/",
        "/about",
        "/services/tax?utm_source=card&x=1",
        "/free-consultation",
        "/admin",
        "/admin/leads/123?view=mine",
        "/v?p=%2Fabout&r=direct&e=1",
        "/cron/daily",
        "/robots.txt",
        "/sitemap.xml",
        "/opengraph-image.png",
        "/no-such-page",
      ]) {
        expect(
          await answer(`https://${host}${path}`),
          `${host}${path}`,
        ).toEqual({ status: 301, location: `${NEW}${path}` });
      }
    },
  );

  it("every old .php address goes straight to its new page (one hop), from either form of the old domain", async () => {
    const literal = (await rules()).filter(
      (r) => !r.has && /^\/[a-z0-9_-]+\.php$/.test(r.source),
    );
    expect(literal.length).toBeGreaterThanOrEqual(60);
    for (const r of literal) {
      // On the new domain the rule answers with the new page's path...
      const here = await answer(`${NEW}${r.source}`);
      expect(here, r.source).toEqual({
        status: 301,
        location: `${NEW}${r.destination}`,
      });
      for (const host of OLD_HOSTS) {
        // ...and on the old domain with the same page on the new domain, directly.
        expect(
          await answer(`https://${host}${r.source}?utm_source=old`),
          `${host}${r.source}`,
        ).toEqual({
          status: 301,
          location: `${NEW}${r.destination}?utm_source=old`,
        });
      }
      // The page it ends on is not redirected again.
      expect(
        (await answer(`${NEW}${r.destination}`)).status,
        r.destination,
      ).toBe(200);
    }
  });

  // Other letter cases (/About.php): the running server matches them like the lower-case form;
  // this helper does not, so tests/e2e/redirects.spec.ts checks them.
  it("the pattern rules go straight to the new page too", async () => {
    const cases: [string, string][] = [
      ["/irs-audits.php", "/services/irs-representation"],
      ["/taxstrategies-business.php", "/"],
    ];
    for (const host of OLD_HOSTS) {
      for (const [from, to] of cases) {
        expect(
          await answer(`https://${host}${from}`),
          `${host}${from}`,
        ).toEqual({ status: 301, location: `${NEW}${to}` });
      }
    }
  });

  it("a port on the Host header does not change the answer", async () => {
    expect(await answer("https://www.shafiqhasancpa.com:443/about")).toEqual({
      status: 301,
      location: `${NEW}/about`,
    });
  });

  it("Next.js never redirects /_next/ (hashed build files): the one thing the old domain still answers", async () => {
    expect(
      await answer(
        "https://www.shafiqhasancpa.com/_next/static/chunks/main.js",
      ),
    ).toEqual({ status: 200, location: null });
  });
});

describe("every other host is left alone", () => {
  it.each(OTHER_HOSTS)(
    "%s: pages are not redirected; an old .php address goes to its page on the same host",
    async (host) => {
      for (const path of ["/", "/about", "/admin", "/free-consultation?x=1"]) {
        expect(
          await answer(`https://${host}${path}`),
          `${host}${path}`,
        ).toEqual({ status: 200, location: null });
      }
      expect(await answer(`https://${host}/about.php`)).toEqual({
        status: 301,
        location: `https://${host}/about`,
      });
    },
  );

  it("the old-domain rules match the Host exactly, anchored at both ends", async () => {
    const hostRules = (await rules()).filter((r) => r.has);
    expect(hostRules.length).toBeGreaterThan(60);
    for (const r of hostRules) {
      expect(r.has).toEqual([
        { type: "host", value: "^(?:www\\.)?shafiqhasancpa\\.com$" },
      ]);
      expect(r.destination.startsWith(`${NEW}/`), r.source).toBe(true);
    }
    // The catch-all is the last of them, after every .php rule.
    const all = await rules();
    const last = all.findLastIndex((r) => r.has);
    expect(all[last].source).toBe("/:path*");
    expect(all.slice(last + 1).every((r) => !r.has)).toBe(true);
  });
});
