/**
 * Supabase Auth errors, reduced to the few answers the admin shows. Nothing here
 * tells whether an email has an account: a wrong email, a wrong password, an
 * unconfirmed or a blocked account all give "invalid".
 */
export type AuthProblem = "invalid" | "rate_limited" | "captcha" | "wrong_code" | "expired" | "weak" | "same" | "unavailable";

interface AuthErrorLike {
  code?: string;
  status?: number;
  name?: string;
}

const INVALID = new Set([
  "invalid_credentials",
  "email_not_confirmed",
  "user_not_found",
  "user_banned",
  "email_address_invalid",
  "validation_failed",
]);
const RATE = new Set(["over_request_rate_limit", "over_email_send_rate_limit", "over_sms_send_rate_limit"]);
const CODE = new Set(["mfa_verification_failed", "mfa_challenge_expired", "mfa_verification_rejected"]);
const EXPIRED = new Set(["otp_expired", "flow_state_expired", "flow_state_not_found", "bad_jwt", "session_not_found", "session_expired"]);

export function authProblem(error: AuthErrorLike | null | undefined): AuthProblem {
  const code = error?.code ?? "";
  if (RATE.has(code) || error?.status === 429) return "rate_limited";
  if (code === "captcha_failed") return "captcha";
  if (CODE.has(code)) return "wrong_code";
  if (EXPIRED.has(code)) return "expired";
  if (code === "weak_password") return "weak";
  if (code === "same_password") return "same";
  if (INVALID.has(code) || error?.status === 400) return "invalid";
  return "unavailable";
}

/** For logs: the error code only, never an email, a code or a token. */
export function authCode(error: AuthErrorLike | null | undefined): string {
  return String(error?.code ?? error?.status ?? error?.name ?? "unknown").slice(0, 40);
}
