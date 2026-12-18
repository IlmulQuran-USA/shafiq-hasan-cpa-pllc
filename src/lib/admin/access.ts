import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Who is asking, for every admin page, action and route handler (and, early, the
 * proxy). The same rule the database enforces in public.is_staff_mfa(), the firm's
 * sign-in rule (docs/admin-v2-plan.md E1, E2): a verified session and a row in `staff`,
 * and either the authenticator code (aal2), or, only for staff without an authenticator
 * while the firm's policy is "optional", the password alone. The database also checks
 * that the session still exists, so access ends at sign-out or removal.
 *
 * - getClaims() verifies the access token's signature (locally with the project's
 *   asymmetric key, or with the Auth server). getSession() is never trusted here.
 * - Password only (aal1), with a verified authenticator: the code is next, and the
 *   database is not asked (as before Stage 5: no admin function runs on a password
 *   alone). Auth says whether there is one (listFactors reads the user from the Auth
 *   server). Only a person without one is asked about, since the firm's rule decides.
 * - admin_me runs in the database with the user's own token (is_staff_mfa, plus the
 *   person's role and name, whether they have an authenticator, and the policy), so
 *   the answer is the database's, not a value from the cookie. The app checks the
 *   password-only case once more against the token itself (staff, no authenticator,
 *   optional): a database that said yes to anything else would still be refused here.
 */
export type Role = "owner" | "staff";
export type MfaPolicy = "required" | "optional";

export type Access =
  | { state: "signed-out" }
  | { state: "expired"; userId: string }
  /** Password passed; the authenticator code is next. */
  | { state: "needs-code"; userId: string }
  /** Password passed; no authenticator yet, and the rule needs one: set-up is next. */
  | { state: "needs-enrol"; userId: string }
  | { state: "no-access"; userId: string }
  | {
      state: "staff";
      userId: string;
      role: Role;
      name: string;
      /** The address in the verified token (getClaims), shown in the menu; "" when it has none. */
      email: string;
      codeAt: number | null;
      /** aal1 only for staff without an authenticator under the "optional" policy. */
      aal: "aal1" | "aal2";
      hasFactor: boolean;
      policy: MfaPolicy;
    };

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
  const aal = claims.aal === "aal2" ? "aal2" : "aal1";
  if (aal === "aal1") {
    const factors = await supabase.auth.mfa.listFactors();
    if (factors.error) throw new AdminUnavailable(rpcCode(factors.error));
    if (factors.data.totp.length > 0) return { state: "needs-code", userId };
  }
  const { data: answer, error: dbError } = await supabase.rpc("admin_me");
  if (dbError) throw new AdminUnavailable(rpcCode(dbError));
  const email = typeof claims.email === "string" ? claims.email : "";
  return accessOf(userId, aal, answer, codeCheckedAt(claims.amr), email);
}

/**
 * The app's state from the token's level and the database's answer (docs/admin-v2-plan.md
 * E2, every row of its table):
 * - aal2: staff when the database says so, otherwise no access;
 * - aal1 (password only): staff only when the database says so AND the answer is the one
 *   case E1 lets in (staff, no authenticator, policy optional); otherwise the code screen
 *   for someone with an authenticator, the set-up screen for someone without.
 */
export function accessOf(
  userId: string,
  aal: "aal1" | "aal2",
  answer: unknown,
  codeAt: number | null,
  email = "",
): Access {
  const me = member(answer);
  if (aal === "aal2") return me ? { state: "staff", userId, ...me, email, codeAt, aal } : { state: "no-access", userId };
  if (me && me.role === "staff" && !me.hasFactor && me.policy === "optional") {
    return { state: "staff", userId, ...me, email, codeAt: null, aal };
  }
  return hasFactorOf(answer) === false ? { state: "needs-enrol", userId } : { state: "needs-code", userId };
}

/** The database's answer about an authenticator: true, false, or null when it did not say. */
function hasFactorOf(answer: unknown): boolean | null {
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) return null;
  const v = (answer as Record<string, unknown>).has_factor;
  return typeof v === "boolean" ? v : null;
}

/** The database's answer, read strictly: anything unexpected is "no access". */
export function member(answer: unknown): { role: Role; name: string; hasFactor: boolean; policy: MfaPolicy } | null {
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) return null;
  const { allowed, role, name, has_factor, policy } = answer as Record<string, unknown>;
  if (allowed !== true || (role !== "owner" && role !== "staff")) return null;
  if (typeof name !== "string" || name.trim() === "" || name.length > 100) return null;
  if (typeof has_factor !== "boolean" || (policy !== "required" && policy !== "optional")) return null;
  return { role, name, hasFactor: has_factor, policy };
}
