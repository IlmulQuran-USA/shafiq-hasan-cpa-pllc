import type { Access } from "./access";
import { TIMED_OUT } from "@/lib/admin/http";

/** Pages a person must reach before having a full staff session. */
export const SIGN_IN_PAGES = ["/admin/login", "/admin/auth/confirm", "/admin/set-password"] as const;
/**
 * Open in every session state: sign-out must work from the code screen too, and each
 * sign-in step (/admin/session/<step>) checks the session itself.
 */
const ALWAYS_OPEN = ["/admin/logout"];
const ALWAYS_OPEN_PREFIX = "/admin/session/";

export type Decision = { kind: "next" } | { kind: "redirect"; to: string; signOut?: boolean };

/**
 * The proxy's early decision for an /admin request. The pages, actions and route
 * handlers check again with the same rule (src/lib/admin/guard.ts), so a mistake here
 * can only send someone to the sign-in page too often, never show a lead.
 * - "unavailable": the database did not answer. The request goes on; the page's own
 *   guard fails the same way and shows the error state, with no data.
 */
export function decide(pathname: string, access: Access | "unavailable"): Decision {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (ALWAYS_OPEN.includes(path) || path.startsWith(ALWAYS_OPEN_PREFIX)) return { kind: "next" };
  // Past the 8 hours: signed out on any admin address (the next request is signed out).
  if (access !== "unavailable" && access.state === "expired") {
    return { kind: "redirect", to: TIMED_OUT, signOut: true };
  }
  if ((SIGN_IN_PAGES as readonly string[]).includes(path)) {
    if (path === "/admin/login" && access !== "unavailable" && access.state === "staff") {
      return { kind: "redirect", to: "/admin" };
    }
    return { kind: "next" };
  }
  if (access === "unavailable" || access.state === "staff") return { kind: "next" };
  if (access.state === "no-access") return { kind: "redirect", to: "/admin/login?notice=no-access", signOut: true };
  // signed-out, needs-code, needs-enrol: the sign-in page shows the right step.
  return { kind: "redirect", to: "/admin/login" };
}

/**
 * /admin is the Leads page until the Dashboard arrives (Stage 7). For a staff member the
 * proxy answers it with a plain redirect, before anything is rendered: rendered as a
 * page, /admin was served as a whole document (status 200) that then redirected from
 * inside, a moment later, which put an extra page between sign-in and the leads (and a
 * WebKit CSP report on that page in CI). The filters of an old link or bookmark
 * (/admin?status=new&page=2) are kept. Returns null for any other address.
 */
export function homeTarget(pathname: string, search: URLSearchParams): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (path !== "/admin") return null;
  const q = new URLSearchParams();
  for (const key of ["status", "page"]) {
    const value = search.get(key);
    if (value !== null) q.set(key, value);
  }
  const s = q.toString();
  return s ? `/admin/leads?${s}` : "/admin/leads";
}
