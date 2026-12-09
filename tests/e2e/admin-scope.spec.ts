import fs from "node:fs";
import path from "node:path";
import { expect, test, type APIRequestContext } from "@playwright/test";

/*
 * Speed is priority 1 (docs/00-PERFORMANCE.md §1): the admin must add no JavaScript,
 * no CSS and no server work to any public page. These checks read the built output;
 * they need no browser, so they run once (chromium-1440).
 */

/** Every public page, plus an unknown address (the 404 page). */
const PUBLIC = [
  "/",
  "/about",
  "/services",
  "/services/accounting-bookkeeping",
  "/services/tax",
  "/services/payroll",
  "/services/irs-representation",
  "/services/business-formation-consulting",
  "/industries",
  "/contact",
  "/free-consultation",
  "/career",
  "/privacy",
  "/disclaimer",
  "/thank-you",
  "/no-such-page",
];

/** Marks that exist only in admin code: the `adm-` class prefix, and the Supabase client. */
const ADMIN_MARKS = [/\badm-[a-z]/, /supabase/i];

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "chromium-1440", "build-output checks run once");
});

async function assets(request: APIRequestContext, url: string) {
  // Script and stylesheet tags, and the chunk lists of client components in the flight data.
  const html = await (await request.get(url)).text();
  return [...new Set([...html.matchAll(/\/_next\/static\/chunks\/[\w.-]+\.(?:js|css)/g)].map((m) => m[0]))];
}

test("the proxy runs for /admin only", () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), ".next/server/functions-config-manifest.json"), "utf8"),
  ) as { functions: Record<string, { matchers?: { regexp: string }[] }> };
  const matchers = manifest.functions["/_middleware"]?.matchers ?? [];
  expect(matchers.length).toBeGreaterThan(0);
  const runs = (p: string) => matchers.some((m) => new RegExp(m.regexp).test(p));
  for (const p of ["/admin", "/admin/login", "/admin/leads/0b6f", "/admin/leads/export"]) expect(runs(p), p).toBe(true);
  for (const p of [...PUBLIC, "/administrator", "/admin-x", "/sitemap.xml", "/robots.txt", "/_next/static/chunks/a.js"]) {
    expect(runs(p), p).toBe(false);
  }
});

test("public pages stay static and get no admin headers", async ({ request }) => {
  for (const url of PUBLIC.filter((u) => u !== "/no-such-page")) {
    const res = await request.get(url);
    expect(res.status(), url).toBe(200);
    const headers = res.headers();
    // Next.js may send the header twice ("1, 1"); either way the page came from the build.
    expect(headers["x-nextjs-prerender"], url).toMatch(/^1(, 1)*$/);
    expect(headers["content-security-policy"] ?? "", url).not.toContain("nonce-");
    expect(headers["cache-control"] ?? "", url).not.toContain("no-store");
  }
  const missing = await request.get("/no-such-page");
  expect(missing.status()).toBe(404);
  expect(missing.headers()["content-security-policy"] ?? "").not.toContain("nonce-");
});

test("no admin CSS or JavaScript in any public page's files", async ({ request }) => {
  const seen = new Map<string, string>();
  const read = async (asset: string) => {
    if (!seen.has(asset)) seen.set(asset, await (await request.get(asset)).text());
    return seen.get(asset)!;
  };
  // Positive control: the marks are really in the admin's own files.
  const adminFiles = await Promise.all((await assets(request, "/admin/login")).map(read));
  expect(adminFiles.some((text) => ADMIN_MARKS[0].test(text))).toBe(true);

  for (const url of PUBLIC) {
    for (const asset of await assets(request, url)) {
      const text = await read(asset);
      for (const mark of ADMIN_MARKS) expect(mark.test(text), `${url}: ${asset} contains ${mark}`).toBe(false);
    }
  }
});
