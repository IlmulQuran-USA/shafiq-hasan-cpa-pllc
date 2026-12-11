import "server-only";

import { readAccess } from "@/lib/admin/access";
import type { AuthFormState } from "@/lib/admin/auth-state";
import { authCode, authProblem } from "@/lib/admin/auth-errors";
import { AdminNotConfigured } from "@/lib/admin/env";
import { adminSupabase } from "@/lib/supabase/admin-server";
import { TIMED_OUT } from "@/lib/admin/http";

/*
 * Sign-in, MFA, password reset and invitation steps (docs/04-ARCHITECTURE.md "Admin").
 * Every call to Supabase Auth runs here, on the server: the browser gets no Supabase
 * code and the session cookie stays HttpOnly. They are reached only through
 * POST /admin/session/<step> (src/app/admin/session/[step]/route.ts), never as Server
 * Actions. The answers are short keys; the forms show the matching text from
 * content/admin.json. Logs carry the error code only, never an email, a password, a
 * code or a token.
 */

const field = (form: FormData, name: string, max: number) => {
  const v = form.get(name);
  return typeof v === "string" ? v.slice(0, max + 1) : "";
};
const answer = (prev: AuthFormState, error: string, fieldName?: string): AuthFormState => ({
  error,
  field: fieldName,
  n: (prev?.n ?? 0) + 1,
});
const go = (prev: AuthFormState, to: string): AuthFormState => ({ go: to, n: (prev?.n ?? 0) + 1 });
const log = (step: string, error: Parameters<typeof authCode>[0]) =>
  console.warn(`[admin] ${step} failed (${authCode(error)})`);

async function client() {
  try {
    return await adminSupabase();
  } catch (err) {
    if (err instanceof AdminNotConfigured) return null;
    throw err;
  }
}

/** After the second factor: staff go on; anyone else is signed out at once. */
async function afterSecondFactor(
  prev: AuthFormState,
  supabase: NonNullable<Awaited<ReturnType<typeof client>>>,
  next: string | null,
): Promise<AuthFormState> {
  let access;
  try {
    access = await readAccess(supabase);
  } catch {
    return go(prev, "/admin");
  }
  if (access.state !== "staff") {
    await supabase.auth.signOut({ scope: "local" });
    return go(prev, access.state === "expired" ? TIMED_OUT : "/admin/login?notice=no-access");
  }
  if (next === "settings") return go(prev, "/admin/settings?done=mfa_on");
  return go(prev, next === "set-password" ? "/admin/set-password" : "/admin");
}

export async function signInStep(prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const email = field(form, "email", 254).trim();
  const password = field(form, "password", 200);
  const captchaToken = field(form, "captcha", 4096) || undefined;
  if (!email) return answer(prev, "email", "email");
  if (!password) return answer(prev, "password", "password");
  if (email.length > 254 || password.length > 200) return answer(prev, "invalid", "email");

  const supabase = await client();
  if (!supabase) return answer(prev, "unavailable");
  const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } });
  if (error) {
    const problem = authProblem(error);
    if (problem === "unavailable") log("sign-in", error);
    const key = problem === "rate_limited" || problem === "captcha" || problem === "unavailable" ? problem : "invalid";
    return answer(prev, key, key === "invalid" ? "email" : undefined);
  }
  return go(prev, "/admin/login");
}

const SIX_DIGITS = /^\d{6}$/;

async function verify(prev: AuthFormState, form: FormData, factorFromForm: boolean): Promise<AuthFormState> {
  const code = field(form, "code", 12).replace(/\s+/g, "");
  const nextField = field(form, "next", 20);
  const next = nextField === "set-password" || nextField === "settings" ? nextField : null;
  if (!SIX_DIGITS.test(code)) return answer(prev, "format", "code");

  const supabase = await client();
  if (!supabase) return answer(prev, "unavailable");
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return go(prev, TIMED_OUT);

  let factorId: string | undefined;
  if (factorFromForm) {
    factorId = field(form, "factor", 64);
  } else {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) {
      log("list-factors", error);
      return answer(prev, "unavailable");
    }
    factorId = data.totp[0]?.id;
    if (!factorId) return go(prev, "/admin/login");
  }
  if (!factorId) return answer(prev, "unavailable");

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    const problem = authProblem(error);
    if (problem === "expired") return go(prev, TIMED_OUT);
    if (problem === "rate_limited") return answer(prev, "rate_limited", "code");
    if (problem === "wrong_code" || problem === "invalid") return answer(prev, "wrong", "code");
    log("mfa-verify", error);
    return answer(prev, "unavailable");
  }
  return afterSecondFactor(prev, supabase, next);
}

/** The code screen: the user's verified authenticator. */
export async function verifyCodeStep(prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  return verify(prev, form, false);
}

/** First-time set-up: the new (unverified) authenticator shown as a QR code. */
export async function enrolStep(prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  return verify(prev, form, true);
}

/** Always the same answer whether or not the address has an account. */
export async function forgotStep(prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const email = field(form, "email", 254).trim();
  const captchaToken = field(form, "captcha", 4096) || undefined;
  if (!email || email.length > 254) return answer(prev, "email", "email");
  const supabase = await client();
  if (!supabase) return answer(prev, "unavailable");
  const { error } = await supabase.auth.resetPasswordForEmail(email, { captchaToken });
  if (error) {
    const problem = authProblem(error);
    if (problem === "rate_limited" || problem === "captcha") return answer(prev, problem);
    if (problem === "unavailable") log("reset-request", error);
  }
  return { done: true, n: (prev?.n ?? 0) + 1 };
}

const TOKEN_HASH = /^[A-Za-z0-9_-]{16,256}$/;

/**
 * The button on /admin/auth/confirm. The link in the email only opens that page; the
 * token is used here, on a POST, so a mail scanner that opens the link first cannot
 * use it up (owner correction, 2026-12-09).
 */
export async function confirmLinkStep(prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const tokenHash = field(form, "token_hash", 256);
  const type = field(form, "type", 10);
  if (!TOKEN_HASH.test(tokenHash) || (type !== "invite" && type !== "recovery")) return answer(prev, "invalid");
  const supabase = await client();
  if (!supabase) return answer(prev, "unavailable");
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) {
    const problem = authProblem(error);
    if (problem === "unavailable") {
      log("confirm-link", error);
      return answer(prev, "unavailable");
    }
    return answer(prev, type === "invite" ? "expired_invite" : "expired_recovery");
  }
  return go(prev, "/admin/set-password");
}

export async function setPasswordStep(prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const password = field(form, "password", 200);
  const repeat = field(form, "repeat", 200);
  if (password.length < 12) return answer(prev, "short", "password");
  if (password.length > 72) return answer(prev, "long", "password");
  if (password !== repeat) return answer(prev, "mismatch", "repeat");

  const supabase = await client();
  if (!supabase) return answer(prev, "unavailable");
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return go(prev, TIMED_OUT);
  const factors = await supabase.auth.mfa.listFactors();
  if (factors.error) {
    log("list-factors", factors.error);
    return answer(prev, "unavailable");
  }
  // Someone with an authenticator must pass it before changing the password.
  if (factors.data.totp.length > 0 && claims.aal !== "aal2") return go(prev, "/admin/login?next=set-password");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    const problem = authProblem(error);
    if (problem === "weak" || problem === "same") return answer(prev, problem, "password");
    if (problem === "expired") return go(prev, TIMED_OUT);
    log("set-password", error);
    return answer(prev, "unavailable");
  }
  if (claims.aal === "aal2") return go(prev, "/admin");
  // Invitation: next comes the authenticator set-up (the sign-in page shows it).
  return go(prev, "/admin/login?notice=password-set");
}
