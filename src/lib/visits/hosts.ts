import site from "../../../content/site.json";

/**
 * The live site's host names: the content's domain, with and without "www.". Requests
 * to any other host (preview deployments, local builds, tests) count nothing (G4).
 */
export function liveHosts(domain: string = site.site.domain): string[] {
  const host = new URL(domain).hostname.toLowerCase();
  const bare = host.replace(/^www\./, "");
  return [...new Set([host, bare, `www.${bare}`])];
}

/** Whether the counter is on: the firm's content setting, read when the site is built (G6). */
export function counterOn(value: string = site.analytics.visit_counter): boolean {
  return value === "on";
}
