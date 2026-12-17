import "server-only";
import { visitEnv } from "@/lib/visits/env";
import type { Visit } from "@/lib/visits/request";
import { visitorValue } from "@/lib/visits/visitor";

let warned = false;

/**
 * Adds one page view through record_visit, with the publishable key and the server's
 * token (L7): the database refuses without the token. Runs after the visitor already
 * has the answer (`after()` in src/app/v/route.ts), so it never delays a page. A failure
 * is logged with a short code only: never the token, the page, an address, a browser
 * string or the country.
 */
export async function recordVisit(visit: Visit): Promise<void> {
  const { url, key, token } = visitEnv();
  if (!url || !key || !token) {
    if (!warned) console.error("[visits] not configured (missing variable)");
    warned = true;
    return;
  }
  try {
    const res = await fetch(`${url.replace(/\/+$/, "")}/rest/v1/rpc/record_visit`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        p_token: token,
        p_path: visit.path,
        p_source: visit.source,
        p_entry: visit.entry,
        p_visitor: visitorValue(token, visit.ip, visit.userAgent),
        p_country: visit.country,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error(`[visits] record failed (http:${res.status})`);
  } catch (error) {
    console.error(
      `[visits] record failed (${error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network"})`,
    );
  }
}

/**
 * Adds one lead to today's count for a country through record_lead_country (Admin v3,
 * docs/admin-v3-plan.md), with the publishable key and the server's token, like
 * recordVisit. Called by the lead form's Server Action after the lead is stored, inside
 * `after()`, only while the counter is on and only on the live site's host names (the
 * rule of /v, G4), so it never stops or delays the lead, its email or the Thank You page.
 * Nothing about the lead is sent: only the country. A failure is logged with a short
 * code only: never the token or the country.
 */
export async function recordLeadCountry(country: string): Promise<void> {
  const { url, key, token } = visitEnv();
  if (!url || !key || !token) return;
  try {
    const res = await fetch(`${url.replace(/\/+$/, "")}/rest/v1/rpc/record_lead_country`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ p_token: token, p_country: country }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error(`[visits] lead country failed (http:${res.status})`);
  } catch (error) {
    console.error(
      `[visits] lead country failed (${error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network"})`,
    );
  }
}
