import { after } from "next/server";
import { counterOn, liveHosts } from "@/lib/visits/hosts";
import { recordVisit } from "@/lib/visits/record";
import { acceptVisit } from "@/lib/visits/request";

/*
 * The visit counter's endpoint (docs/admin-v2-plan.md G2 to G4, G7): one GET per page
 * view from the beacon of the public pages. It is outside every page, so no page
 * changes; it reads the request, so it is never cached (no-store) by the CDN or the
 * browser. Every request gets the same empty 204 at once and sets no cookie. A counted
 * one is written after the answer has gone (`after()`): the visitor never waits.
 *
 * While the firm's setting is "off" (content/site.json analytics.visit_counter, the
 * default) nothing is ever written, whatever is sent.
 */

const HOSTS = liveHosts();
const ON = counterOn();

function answer() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

export function GET(request: Request) {
  const visit = ON ? acceptVisit(request, HOSTS) : null;
  if (visit) after(() => recordVisit(visit));
  return answer();
}

/** Without this, Next.js would answer HEAD with the GET handler. Nothing is counted. */
export function HEAD() {
  return answer();
}
