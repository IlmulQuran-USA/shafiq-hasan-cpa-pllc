import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { acceptVisit, BOT } = await import("@/lib/visits/request");

/* Which requests to /v count (docs/admin-v2-plan.md G4, G7). Everything else: nothing written. */

const HOSTS = ["www.shcpausa.com", "shcpausa.com"];
const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

/** What the beacon's fetch sends from https://www.shcpausa.com/services/tax. */
function req({
  method = "GET",
  query = "?p=%2Fservices%2Ftax&r=google&e=1",
  headers = {},
  drop = [],
}: { method?: string; query?: string; headers?: Record<string, string>; drop?: string[] } = {}) {
  const base: Record<string, string> = {
    host: "www.shcpausa.com",
    "sec-fetch-site": "same-origin",
    "sec-fetch-mode": "cors",
    "sec-fetch-dest": "empty",
    "x-visit": "1",
    referer: "https://www.shcpausa.com/services/tax",
    "user-agent": SAFARI,
    "x-real-ip": "203.0.113.7",
    ...headers,
  };
  for (const d of drop) delete base[d];
  return new Request(`https://www.shcpausa.com/v${query}`, { method, headers: base });
}

describe("acceptVisit", () => {
  it("counts the beacon's own request: the page, the source and the first page of a visit", () => {
    expect(acceptVisit(req(), HOSTS)).toEqual({
      path: "/services/tax",
      source: "google",
      entry: true,
      ip: "203.0.113.7",
      userAgent: SAFARI,
      // Admin v3: no x-vercel-ip-country header here (not on Vercel), so Unknown.
      country: "ZZ",
    });
    expect(acceptVisit(req({ headers: { "x-vercel-ip-country": "CA" } }), HOSTS)).toMatchObject({ country: "CA" });
    expect(acceptVisit(req({ query: "?e=0&r=direct&p=%2F" }), HOSTS)).toMatchObject({
      path: "/",
      source: "direct",
      entry: false,
    });
    expect(
      acceptVisit(req({ headers: { host: "shcpausa.com", referer: "https://shcpausa.com/" } }), HOSTS),
    ).not.toBeNull();
  });

  it("takes the address from x-real-ip, else the first of x-forwarded-for, else none", () => {
    expect(
      acceptVisit(req({ drop: ["x-real-ip"], headers: { "x-forwarded-for": "198.51.100.2, 10.0.0.1" } }), HOSTS)?.ip,
    ).toBe("198.51.100.2");
    expect(acceptVisit(req({ drop: ["x-real-ip"] }), HOSTS)?.ip).toBeNull();
  });

  it.each([
    ["a HEAD request", { method: "HEAD" }],
    ["a POST", { method: "POST" }],
    ["a preview or local host", { headers: { host: "shafiq-hasan-cpa-git-x.vercel.app" } }],
    ["a link, image or address-bar visit (not same-origin)", { headers: { "sec-fetch-site": "none" } }],
    ["another site's page", { headers: { "sec-fetch-site": "cross-site" } }],
    ["a top-level navigation", { headers: { "sec-fetch-mode": "navigate" } }],
    ["an image request", { headers: { "sec-fetch-dest": "image" } }],
    [
      "no Sec-Fetch headers (an old browser or a script)",
      { drop: ["sec-fetch-site", "sec-fetch-mode", "sec-fetch-dest"] },
    ],
    ["no X-Visit header", { drop: ["x-visit"] }],
    ["a Referer from another site", { headers: { referer: "https://evil.example/" } }],
    ["a Referer over http", { headers: { referer: "http://www.shcpausa.com/" } }],
    ["no Referer", { drop: ["referer"] }],
    ["a cookie", { headers: { cookie: "a=1" } }],
    ["no browser string", { drop: ["user-agent"] }],
    ["a browser string over 512 characters", { headers: { "user-agent": "M".repeat(513) } }],
    [
      "Googlebot",
      { headers: { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" } },
    ],
    [
      "Lighthouse",
      {
        headers: { "user-agent": "Mozilla/5.0 (Linux; Android 11) Chrome/129 Mobile Safari/537.36 Chrome-Lighthouse" },
      },
    ],
    [
      "headless Chrome",
      { headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/131.0 Safari/537.36" } },
    ],
    ["curl", { headers: { "user-agent": "curl/8.5.0" } }],
    ["a query over 200 bytes", { query: `?p=%2F${"a".repeat(200)}&r=google&e=1` }],
    ["an extra parameter", { query: "?p=%2F&r=google&e=1&x=1" }],
    ["a missing parameter", { query: "?p=%2F&r=google" }],
    ["a repeated parameter", { query: "?p=%2F&p=%2Fabout&r=google" }],
    ["a page with capitals or a query", { query: "?p=%2FAbout%3Fa%3D1&r=google&e=1" }],
    ["a page outside the site's shape", { query: "?p=about&r=google&e=1" }],
    ["an admin page", { query: "?p=%2Fadmin%2Fleads&r=direct&e=0" }],
    ["the admin itself", { query: "?p=%2Fadmin&r=direct&e=0" }],
    ["an unknown source", { query: "?p=%2F&r=https%3A%2F%2Fevil.example&e=1" }],
    ["an entry value other than 0 or 1", { query: "?p=%2F&r=google&e=2" }],
  ] as const)("refuses %s", (_, opts) => {
    expect(acceptVisit(req(opts as Parameters<typeof req>[0]), HOSTS)).toBeNull();
  });

  it("the bot list does not catch the usual browsers", () => {
    for (const ua of [
      SAFARI,
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.7; rv:133.0) Gecko/20100101 Firefox/133.0",
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36",
    ]) {
      expect(BOT.test(ua), ua).toBe(false);
    }
  });
});
