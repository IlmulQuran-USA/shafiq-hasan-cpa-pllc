/*
 * Where a visit came from, worked out in the visitor's browser from the referring
 * address (docs/admin-v2-plan.md G2). Only the category leaves the browser, never the
 * address. Shared by the beacon (public pages) and the /v route, so this file holds no
 * server code and nothing secret; the database keeps the same list
 * (supabase/migrations/20261211164739_admin_v2_visits.sql, private.visit_sources).
 */

export const SOURCES = [
  "direct",
  "google",
  "bing",
  "duckduckgo",
  "yahoo",
  "facebook",
  "instagram",
  "linkedin",
  "x",
  "youtube",
  "email",
  "other-site",
] as const;
export type Source = (typeof SOURCES)[number];

/** The referring host (without "www.") against each category, first match wins. */
const RULES: [RegExp, Source][] = [
  [
    /^(mail\.google\.com|outlook\.(live|office|office365)\.com|mail\.yahoo\.com|mail\.aol\.com|mail\.proton\.me|com\.google\.android\.gm)$/,
    "email",
  ],
  [/(^|\.)google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$|^com\.google\.android\.googlequicksearchbox$/, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
  [/(^|\.)yahoo\.com$/, "yahoo"],
  [/(^|\.)(facebook\.com|fb\.com)$/, "facebook"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, "linkedin"],
  [/^(x\.com|twitter\.com|t\.co)$/, "x"],
  [/(^|\.)youtube\.com$|^youtu\.be$/, "youtube"],
];

/** The category of `referrer` for a page of `origin`: no referrer or this site is "direct". */
export function sourceOf(referrer: string, origin: string): Source {
  if (!referrer) return "direct";
  let url: URL;
  try {
    url = new URL(referrer);
  } catch {
    return "other-site";
  }
  if (url.origin === origin) return "direct";
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  return RULES.find(([re]) => re.test(host))?.[1] ?? "other-site";
}

/**
 * The first page of a visit: a new page load (not a reload or a step back) that was
 * not reached from this site. Known without storing anything.
 */
export function isEntry(navigationType: string | undefined, referrer: string, origin: string): boolean {
  if (navigationType !== "navigate" && navigationType !== "prerender") return false;
  if (!referrer) return true;
  try {
    return new URL(referrer).origin !== origin;
  } catch {
    return true;
  }
}
