"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { rpcCode } from "@/lib/admin/access";
import { authCode, authProblem } from "@/lib/admin/auth-errors";
import { staffOrNull, type Staff } from "@/lib/admin/guard";
import { TIMED_OUT } from "@/lib/admin/http";
import { sameOriginHeaders } from "@/lib/admin/origin";
import { ADMIN_COOKIE } from "@/lib/admin/cookies";
import { NUDGE_COOKIE } from "@/lib/admin/nudge";
import { isRetentionChoice } from "@/lib/admin/retention";
import {
  checkOwnerCode,
  ownerRpcProblem,
  SESSION_ENDED,
  type OwnerProblem,
} from "@/lib/admin/owner-step";

/*
 * The Settings page (docs/admin-v2-plan.md C10, E2; checklist 7.1 to 7.5):
 * - My account: change the password; turn one's own authenticator off (staff only, and
 *   only while the firm's policy is Optional). Both ask for a current code first, every
 *   time, and go through Supabase Auth with the person's own session; the Auth triggers
 *   log them (password_changed, mfa_removed).
 * - The firm (owner): the MFA policy, with the warning ticked and a fresh code; the
 *   database refuses without either and logs the change by trigger (mfa_policy_changed).
 * - The firm (owner): the retention rule (P4), with a fresh code; logged by trigger
 *   (retention_changed).
 * Each starts with the same origin check as the team actions. Logs carry codes only.
 */

export type SettingsState = { error?: OwnerProblem; n: number } | null;

const PASSWORD_MIN = 12;
const PASSWORD_MAX = 72;

/** The checks every settings change starts with: the origin, then a signed-in person. */
async function signedIn() {
  if (!sameOriginHeaders(await headers())) return "refused" as const;
  let staff;
  try {
    staff = await staffOrNull();
  } catch {
    return "unavailable" as const;
  }
  if (!staff) redirect(TIMED_OUT);
  return staff;
}

/** The code typed into the form, checked with Auth now (a fresh check). Null when it passed. */
async function code(staff: Staff, form: FormData, required: boolean) {
  let problem;
  try {
    problem = await checkOwnerCode(staff.supabase, form.get("code"), {
      required,
    });
  } catch {
    problem = "unavailable" as const;
  }
  if (problem === SESSION_ENDED) redirect(TIMED_OUT);
  return problem;
}

/** 7.1: a new password, twice, after a current code. */
export async function passwordAction(
  prev: SettingsState,
  form: FormData,
): Promise<SettingsState> {
  const n = (prev?.n ?? 0) + 1;
  const staff = await signedIn();
  if (typeof staff === "string") return { error: staff, n };
  // Without an authenticator there is no code to prove it is really them: "Forgot your
  // password?" (an email link) is the way, and the page says so.
  if (!staff.hasFactor) return { error: "refused", n };
  const password = form.get("password");
  const repeat = form.get("repeat");
  if (typeof password !== "string" || password.length < PASSWORD_MIN)
    return { error: "password_short", n };
  if (password.length > PASSWORD_MAX) return { error: "password_long", n };
  if (password !== repeat) return { error: "password_mismatch", n };

  const problem = await code(staff, form, true);
  if (problem) return { error: problem, n };

  const { error } = await staff.supabase.auth.updateUser({ password });
  if (error) {
    const p = authProblem(error);
    if (p === "weak") return { error: "password_weak", n };
    if (p === "same") return { error: "password_same", n };
    if (p === "expired") redirect(TIMED_OUT);
    console.warn(`[settings] password failed (${authCode(error)})`);
    return { error: "unavailable", n };
  }
  redirect("/admin/settings?done=password");
}

/** 7.2: one's own authenticator off: staff only, policy Optional, a current code first. */
export async function authenticatorOffAction(
  prev: SettingsState,
  form: FormData,
): Promise<SettingsState> {
  const n = (prev?.n ?? 0) + 1;
  const staff = await signedIn();
  if (typeof staff === "string") return { error: staff, n };
  if (staff.role !== "staff" || staff.policy !== "optional" || !staff.hasFactor)
    return { error: "refused", n };

  const problem = await code(staff, form, true);
  if (problem) return { error: problem, n };

  const { data, error } = await staff.supabase.auth.mfa.listFactors();
  if (error) {
    console.warn(`[settings] factors failed (${authCode(error)})`);
    return { error: "unavailable", n };
  }
  for (const factor of data.totp) {
    // Supabase Auth itself removes a verified factor only for an aal2 session: the code
    // just checked made this one aal2.
    const { error: offError } = await staff.supabase.auth.mfa.unenroll({
      factorId: factor.id,
    });
    if (offError) {
      console.warn(
        `[settings] authenticator off failed (${authCode(offError)})`,
      );
      return { error: "unavailable", n };
    }
  }
  redirect("/admin/settings?done=mfa_off");
}

/** 7.3 to 7.5: the firm's MFA policy (owner), with the warning ticked and a fresh code. */
export async function policyAction(
  prev: SettingsState,
  form: FormData,
): Promise<SettingsState> {
  const n = (prev?.n ?? 0) + 1;
  const staff = await signedIn();
  if (typeof staff === "string") return { error: staff, n };
  if (staff.role !== "owner" || staff.aal !== "aal2")
    return { error: "refused", n };
  const policy = form.get("policy");
  if (policy !== "required" && policy !== "optional")
    return { error: "invalid", n };
  const acknowledged = form.get("acknowledged") === "on";
  if (!acknowledged) return { error: "acknowledge", n };

  const problem = await code(staff, form, false);
  if (problem) return { error: problem, n };

  const { error } = await staff.supabase.rpc("settings_set_mfa_policy", {
    p_policy: policy,
    p_acknowledged: acknowledged,
  });
  if (error) {
    const c = rpcCode(error);
    console.warn(`[settings] policy failed (${c})`);
    return { error: ownerRpcProblem(c), n };
  }
  redirect("/admin/settings?done=policy");
}

/**
 * After v2 (P4): the firm's retention rule (owner), with a fresh code (as for the sign-in
 * rule). The database refuses without either and logs the change by trigger
 * (retention_changed, from and to); the same value again changes nothing.
 */
export async function retentionAction(
  prev: SettingsState,
  form: FormData,
): Promise<SettingsState> {
  const n = (prev?.n ?? 0) + 1;
  const staff = await signedIn();
  if (typeof staff === "string") return { error: staff, n };
  if (staff.role !== "owner" || staff.aal !== "aal2")
    return { error: "refused", n };
  const choice = form.get("months");
  if (!isRetentionChoice(choice)) return { error: "invalid", n };

  const problem = await code(staff, form, false);
  if (problem) return { error: problem, n };

  const { error } = await staff.supabase.rpc("settings_set_retention", {
    p_months: choice === "off" ? null : Number(choice),
  });
  if (error) {
    const c = rpcCode(error);
    console.warn(`[settings] retention failed (${c})`);
    return { error: ownerRpcProblem(c), n };
  }
  redirect("/admin/settings?done=retention#adm-retention");
}

/**
 * L11: "Remind me next week" on the authenticator reminder. A cookie of the admin only
 * (path /admin, HttpOnly, Secure, SameSite Strict, like the session's), for 7 days. It
 * only hides the reminder; it changes no right and no setting.
 */
export async function remindLaterAction(): Promise<void> {
  const staff = await signedIn();
  if (typeof staff === "string") return;
  (await cookies()).set(NUDGE_COOKIE, "1", {
    ...ADMIN_COOKIE,
    maxAge: 7 * 24 * 60 * 60,
  });
}
