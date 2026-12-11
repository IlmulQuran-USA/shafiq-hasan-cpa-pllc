import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Who is asking, for every admin page, action and route handler (and, early, the
 * proxy). The same rule the database enforces in public.is_staff_mfa(): a verified
 * session at aal2 (password + authenticator code) and a row in `staff`. The database
 * also checks that the session still exists, so access ends at sign-out.
 *
 * - getClaims() verifies the access token's signature (locally with the project's
 *   asymmetric key, or with the Auth server). getSession() is never trusted here.
 * - admin_whoami runs in the database with the user's own token (the same rule as
 *   is_staff_mfa, plus the person's role and name), so the answer is the database's,
 *   not a value from the cookie.
 */
export type Role = "owner" | "staff";

export type Access =
  | { state: "signed-out" }
  | { state: "expired"; userId: string }
  | { state: "needs-mfa"; userId: string }
  | { state: "no-access"; userId: string }
  | { state: "staff"; userId: string; role: Role; name: string; codeAt: number | null };

export class AdminUnavailable extends Error {
  constructor(public readonly code: string) {
    super(`admin-unavailable:${code}`);
    this.name = "AdminUnavailable";
  }
}

/** A database or Auth error's code for logs and AdminUnavailable: short, never a message. */
export const rpcCode = (error: { code?: unknown } | null | undefined) => String(error?.code ?? "rpc").slice(0, 20);

/** A session lasts 8 hours from sign-in (owner decision D5, 2026-12-09). */
export const SESSION_MAX_SECONDS = 8 * 60 * 60;

/**
 * When this session signed in: the earliest time in the token's `amr` list (password,
 * invitation or reset link, then the authenticator). A token refresh keeps these
 * times, so this is an absolute limit, unlike the cookie's age or the token's `iat`.
 * No usable time: treated as too old.
 */
export function signedInAt(amr: unknown): number | null {
  if (!Array.isArray(amr)) return null;
  const times = amr
    .map((a) => (a && typeof a === "object" ? (a as { timestamp?: unknown }).timestamp : undefined))
    .filter((t): t is number => typeof t === "number" && Number.isFinite(t) && t > 0);
  return times.length ? Math.min(...times) : null;
}

/**
 * When the session's authenticator code was last checked: the newest `totp` time in the
 * token's `amr` list. Auth writes it at each check, the sign-in's and the owner's fresh
 * code before an export or a delete (docs/admin-v2-plan.md L2). Null when there is none.
 */
export function codeCheckedAt(amr: unknown): number | null {
  if (!Array.isArray(amr)) return null;
  const times = amr
    .filter((a) => a && typeof a === "object" && (a as { method?: unknown }).method === "totp")
    .map((a) => (a as { timestamp?: unknown }).timestamp)
    .filter((t): t is number => typeof t === "number" && Number.isFinite(t) && t > 0);
  return times.length ? Math.max(...times) : null;
}

export async function readAccess(supabase: SupabaseClient<Database>): Promise<Access> {
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims || typeof claims.sub !== "string" || claims.sub === "") return { state: "signed-out" };
  const userId = claims.sub;
  const since = signedInAt(claims.amr);
  if (since === null || Date.now() / 1000 - since > SESSION_MAX_SECONDS) return { state: "expired", userId };
  if (claims.aal !== "aal2") return { state: "needs-mfa", userId };
  const { data: whoami, error: dbError } = await supabase.rpc("admin_whoami");
  if (dbError) throw new AdminUnavailable(rpcCode(dbError));
  const me = member(whoami);
  return me ? { state: "staff", userId, ...me, codeAt: codeCheckedAt(claims.amr) } : { state: "no-access", userId };
}

/** The database's answer, read strictly: anything unexpected is "no access". */
export function member(answer: unknown): { role: Role; name: string } | null {
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) return null;
  const { allowed, role, name } = answer as Record<string, unknown>;
  if (allowed !== true || (role !== "owner" && role !== "staff")) return null;
  if (typeof name !== "string" || name.trim() === "" || name.length > 100) return null;
  return { role, name };
}
