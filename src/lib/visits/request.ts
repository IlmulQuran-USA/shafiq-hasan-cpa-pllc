import "server-only";
import { z } from "zod";
import { countryOf } from "@/lib/visits/country";
import { SOURCES, type Source } from "@/lib/visits/source";

/*
 * Which requests to /v are counted (docs/admin-v2-plan.md G4, G7). Everything else is
 * answered the same way (204, nothing written), so a prober learns nothing. No request
 * data is kept: the result is the page, the source and whether it was the first page of
 * a visit, plus the address and browser string only to make the day's person value
 * (src/lib/visits/visitor.ts), which never leaves the server, and the country Vercel
 * gives the request (src/lib/visits/country.ts), counted per day and never logged.
 */

export type Visit = { path: string; source: Source; entry: boolean; ip: string | null; userAgent: string; country: string };

/**
 * Crawlers, preview fetchers, speed tests and scripts (G7, layer 2). Browsers that run
 * the beacon and send none of these words are counted.
 */
export const BOT =
  /bot\b|bot\/|crawl|spider|slurp|archiver|lighthouse|pagespeed|headlesschrome|phantomjs|selenium|puppeteer|playwright|webdriver|prerender|preview|facebookexternalhit|embedly|semrush|ahrefs|mj12|petal|yandex|baidu|bytespider|applebot|googleother|google-inspectiontool|gptbot|chatgpt|claude|anthropic|perplexity|ccbot|curl|wget|python|httpclient|okhttp|axios|node-fetch|undici|go-http|java\/|libwww|scrapy/i;

/** The query the beacon sends, and nothing else: p (the page), r (the source), e (first page of a visit). */
const Query = z.strictObject({
  p: z
    .string()
    .regex(/^\/[a-z0-9\-/]{0,100}$/)
    .refine((p) => p !== "/admin" && !p.startsWith("/admin/")),
  r: z.enum(SOURCES),
  e: z.enum(["0", "1"]),
});

export function acceptVisit(request: Request, hosts: readonly string[]): Visit | null {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  const h = request.headers;
  const host = h.get("host") ?? "";
  if (!hosts.includes(host)) return null;

  // Only the site's own script, run by a browser: a fetch from one of its pages (a
  // link, image, prefetch or address-bar visit carries other values), with a header
  // another site cannot send without a CORS preflight, which /v never answers.
  if (h.get("sec-fetch-site") !== "same-origin") return null;
  if (h.get("sec-fetch-mode") !== "cors") return null;
  if (h.get("sec-fetch-dest") !== "empty") return null;
  if (h.get("x-visit") !== "1") return null;
  try {
    if (new URL(h.get("referer") ?? "").origin !== `https://${host}`) return null;
  } catch {
    return null;
  }
  if (h.has("cookie")) return null;

  const userAgent = h.get("user-agent") ?? "";
  if (!userAgent || userAgent.length > 512 || BOT.test(userAgent)) return null;

  // Exactly p, r and e, once each, in 200 bytes at most.
  if (url.search.length > 200) return null;
  const keys = [...url.searchParams.keys()];
  if (new Set(keys).size !== keys.length) return null;
  const query = Query.safeParse(Object.fromEntries(url.searchParams));
  if (!query.success) return null;

  const forwarded = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0];
  const ip = forwarded?.trim() || null;
  return { path: query.data.p, source: query.data.r, entry: query.data.e === "1", ip, userAgent, country: countryOf(h) };
}
