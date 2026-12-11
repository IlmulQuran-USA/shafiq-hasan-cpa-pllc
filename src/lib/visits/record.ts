import "server-only";
import { visitEnv } from "@/lib/visits/env";
import type { Visit } from "@/lib/visits/request";
import { visitorValue } from "@/lib/visits/visitor";

let warned = false;

/**
 * Adds one page view through record_visit, with the publishable key and the server's
 * token (L7): the database refuses without the token. Runs after the visitor already
 * has the answer (`after()` in src/app/v/route.ts), so it never delays a page. A failure
 * is logged with a short code only: never the token, the page, an address or a browser
 * string.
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
