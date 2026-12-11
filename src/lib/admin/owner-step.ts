import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { authCode, authProblem } from "./auth-errors";

/*
 * The owner's dangerous actions: export, the Audit log as a file, delete
 * (docs/admin-v2-plan.md C6, C7, L2, L4, L10). Each asks for a reason where the plan
 * says so and for an authenticator code when the last one is more than 5 minutes old.
 * The database decides: private.require_owner_fresh_code() reads the time of the last
 * code check from the signed token (42501 for anyone but an owner, AD001 when the code
 * is too old).
 */

/** What an owner's dialog can be told. Each has its words in content/admin.json `owner.errors`. */
export type OwnerProblem =
  | "reason"
  | "confirm"
  | "code_format"
  | "code_wrong"
  | "code_needed"
  | "rate_limited"
  | "invalid"
  | "missing"
  | "refused"
  | "unavailable"
  // Stage 5, the team and the firm's settings (docs/admin-v2-plan.md C8, C9, C10):
  | "last_owner"
  | "try_again"
  | "already_member"
  | "self"
  | "accepted"
  | "acknowledge"
  | "name"
  | "email"
  | "password_short"
  | "password_long"
  | "password_mismatch"
  | "password_weak"
  | "password_same"
  | "invite_failed";

/** The session ended while the dialog was open: the caller sends the person to sign in. */
export const SESSION_ENDED = "expired" as const;

export const REASON_MIN = 10;
export const REASON_MAX = 300;

/** The reason as the database keeps it (trimmed, Windows line breaks as one), or null if its length is wrong. */
export function readReason(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.replace(/\r\n?/g, "\n").trim();
  return v.length >= REASON_MIN && v.length <= REASON_MAX ? v : null;
}

/**
 * The code typed into the dialog, checked with Auth as at sign-in: a new authenticator
 * check, after which the session's token carries its time (the cookies are set by the
 * Supabase client). An empty field checks nothing: the database then decides whether the
 * last code is recent enough, and asks for one (AD001) if not.
 */
export async function checkOwnerCode(
  supabase: SupabaseClient<Database>,
  raw: unknown,
  { required = false }: { required?: boolean } = {},
): Promise<OwnerProblem | typeof SESSION_ENDED | null> {
  const code = typeof raw === "string" ? raw.replace(/\s+/g, "") : "";
  // `required`: a change of one's own password or authenticator always asks for a code.
  if (code === "") return required ? "code_format" : null;
  if (!/^\d{6}$/.test(code)) return "code_format";
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) {
    console.warn(`[admin] owner code: factors failed (${authCode(error)})`);
    return "unavailable";
  }
  const factorId = data.totp[0]?.id;
  if (!factorId) return "unavailable";
  const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (!verifyError) return null;
  const problem = authProblem(verifyError);
  if (problem === "expired") return SESSION_ENDED;
  if (problem === "rate_limited") return "rate_limited";
  if (problem === "wrong_code" || problem === "invalid") return "code_wrong";
  console.warn(`[admin] owner code: verify failed (${authCode(verifyError)})`);
  return "unavailable";
}

/** A database refusal of an owner's function, in the dialog's words. */
export function ownerRpcProblem(code: string): OwnerProblem {
  switch (code) {
    case "AD001":
      return "code_needed";
    case "42501":
      return "refused";
    case "22023":
      return "invalid";
    case "P0002":
      return "missing";
    // The last owner (the Stage 2 trigger, or the authenticator rule of team_reset_mfa).
    case "23514":
      return "last_owner";
    // Two owners changing each other at the same moment: one of them may try again.
    case "40P01":
    case "40001":
      return "try_again";
    case "AD010":
      return "already_member";
    case "AD011":
      return "self";
    case "AD012":
      return "accepted";
    case "AD013":
      return "acknowledge";
    default:
      return "unavailable";
  }
}
