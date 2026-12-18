import { expect, test, type APIResponse } from "@playwright/test";
import { findTrace, isImage, searchable } from "../../scripts/ai-trace-lib.mjs";
import { DEV_ROUTES, PUBLIC_ROUTES } from "./routes";

/*
 * No trace of AI tools on the site (the owner, 2026-12-18). What a visitor's browser
 * receives, as the server sends it: every public page (its HTML and the data a click in
 * the site loads), its response headers, and every file of the site the page names
 * (scripts, stylesheets, fonts, icons, pictures), plus robots.txt, the sitemap and the
 * icons. Text in full, pictures by their metadata, fonts not searched
 * (scripts/ai-trace.mjs, which also searches the whole build's output in CI).
 * The server's answers do not change with the browser: run once.
 */
test.describe.configure({ timeout: 240_000 });

const EXTRA = ["/robots.txt", "/sitemap.xml", "/icon.png", "/apple-icon.png", "/opengraph-image.png", "/manifest.webmanifest"];

test("no page, file or header names an AI tool", async ({ request, browserName }, info) => {
  test.skip(browserName !== "chromium" || !info.project.name.endsWith("1440"), "Once: the server's answers are the same for every browser.");
  const base = info.project.use.baseURL!;
  const found: string[] = [];
  const searched = new Set<string>();

  const check = async (url: string, res: APIResponse) => {
    const headers = res.headersArray().map((h) => `${h.name}: ${h.value}`).join("\n");
    for (const hit of findTrace(headers)) found.push(`${url} header: "${hit.word}" … ${hit.near}`);
    const name = new URL(url, base).pathname;
    const text = searchable(name, await res.body());
    if (text !== null) for (const hit of findTrace(text)) found.push(`${url}: "${hit.word}" … ${hit.near}`);
    return text;
  };
  const fetchOnce = async (url: string) => {
    if (searched.has(url)) return null;
    searched.add(url);
    const res = await request.get(url);
    if (res.status() === 404 && EXTRA.includes(url)) return null; // the site has no manifest
    expect(res.status(), url).toBeLessThan(400);
    return check(url, res);
  };

  const pages = [...PUBLIC_ROUTES.map((r) => r.path), ...DEV_ROUTES];
  for (const path of pages) {
    const res = await request.get(path);
    searched.add(path);
    const html = (await check(path, res)) ?? "";
    // The data a click in the site loads instead of the HTML.
    await check(`${path} (RSC)`, await request.get(path, { headers: { RSC: "1" } }));
    // Every file of the site the page names: src, href, srcset.
    const urls = new Set<string>();
    for (const m of html.matchAll(/(?:src|href|srcset|imagesrcset)="([^"]+)"/g)) {
      for (const part of m[1].split(",")) {
        const u = part.trim().split(/\s+/)[0].replace(/&amp;/g, "&");
        if (u.startsWith("/") && !u.startsWith("//")) urls.add(u);
      }
    }
    for (const u of urls) {
      const own = u.split(/[?#]/)[0];
      // Other pages are searched in their own turn; files are what is left.
      if (u.startsWith("/_next/") || /\.[a-z0-9]+$/i.test(own) || isImage(own)) await fetchOnce(u);
    }
  }
  for (const u of EXTRA) await fetchOnce(u);

  expect(searched.size).toBeGreaterThan(pages.length + 10);
  expect(found, `searched ${searched.size} addresses`).toEqual([]);
});
