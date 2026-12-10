import { readdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { publicCsp, securityHeaders } from "../../src/lib/security/headers";
import { scrollThrough, settled, stubTurnstile, watchCsp } from "./helpers";

/*
 * Phase 6: the public pages' static headers in a real browser (docs/06-SECURITY.md →
 * "Headers", "CSP, public pages"). Every page under src/app/(site) and the 404 page:
 * the exact CSP (one, never two), every security header, no X-Powered-By, no cookie,
 * the page's own inline scripts ran (React took over the page), Turnstile loads where
 * there is a form, and the browser reports no CSP violation. The forms themselves are
 * sent under the same watch in forms.spec.ts, the map in contact.spec.ts.
 * Chromium and WebKit, at 375 and 1440.
 */

/** Every public page: each page.tsx under src/app/(site), route groups left out. */
function pageRoutes(dir: string, route = ""): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name === "page.tsx") found.push(route || "/");
    if (entry.isDirectory()) {
      const segment = /^\(.*\)$/.test(entry.name) ? "" : `/${entry.name}`;
      found.push(...pageRoutes(path.join(dir, entry.name), `${route}${segment}`));
    }
  }
  return found;
}

const ROUTES = pageRoutes(path.join(process.cwd(), "src/app/(site)")).sort();
const NOT_FOUND = "/no-such-page";

test("the list covers the pages the docs name (sanity check of the route walk)", () => {
  for (const url of ["/", "/about", "/contact", "/free-consultation", "/services/tax", "/thank-you", "/privacy"]) {
    expect(ROUTES).toContain(url);
  }
  expect(ROUTES.some((r) => r.startsWith("/admin"))).toBe(false);
});

test("the watch itself works: an image and a script from another host are blocked and reported", async ({ page }) => {
  const violations = await watchCsp(page);
  await stubTurnstile(page);
  await page.route("https://blocked.example/**", (route) => route.fulfill({ status: 200, body: "" }));
  await page.goto("/");
  await page.evaluate(() => {
    const img = document.createElement("img");
    img.src = "https://blocked.example/pixel.png";
    document.body.append(img);
    const script = document.createElement("script");
    script.src = "https://blocked.example/x.js";
    document.body.append(script);
  });
  await expect.poll(() => violations.filter((v) => v.includes("blocked.example")).length).toBeGreaterThanOrEqual(2);
});

for (const url of [...ROUTES, NOT_FOUND]) {
  test(`${url}: static CSP and security headers, no cookie, scripts ran, no violation`, async ({ page }) => {
    const violations = await watchCsp(page);
    await stubTurnstile(page);
    const res = await page.goto(url);
    expect(res?.status()).toBe(url === NOT_FOUND ? 404 : 200);

    const headers = await res!.allHeaders();
    const csp = (await res!.headersArray()).filter((h) => h.name.toLowerCase() === "content-security-policy");
    expect(csp.map((h) => h.value)).toEqual([publicCsp()]);
    for (const { key, value } of securityHeaders) expect(headers[key.toLowerCase()], key).toBe(value);
    expect(headers["x-powered-by"]).toBeUndefined();
    expect(headers["set-cookie"]).toBeUndefined();

    // The inline scripts (the page's own data) ran: React has taken over the page.
    await expect
      .poll(() => page.evaluate(() => Object.keys(document.querySelector("main") ?? {}).some((k) => k.startsWith("__react"))))
      .toBe(true);

    // Lazy parts: scroll through, and where there is a lead form, show interest so Turnstile loads.
    await scrollThrough(page);
    const field = page.locator(".lead-form input:visible").first();
    if (await field.count()) {
      await field.focus();
      await expect(page.locator(".lead-form .turnstile-box")).toHaveAttribute("data-turnstile-stub", "rendered");
      await expect(page.locator('.lead-form iframe[src^="https://challenges.cloudflare.com/"]')).toHaveCount(1);
    }
    await page.waitForLoadState("networkidle");
    await settled(page);
    expect(violations).toEqual([]);
  });
}
