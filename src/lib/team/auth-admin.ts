import "server-only";
import { createClient } from "@supabase/supabase-js";
import { adminEnv } from "@/lib/admin/env";

/*
 * The Supabase Auth admin calls of the Team page, and nothing else (docs/admin-v2-plan.md
 * D). The secret key opens Supabase's Auth admin API: with it anyone could change any
 * password or remove any authenticator, so it equals the owner's account. That is why:
 * - only three calls are here: invite, block sign-in (ban), lift the block;
 * - only src/actions/team.ts may import this file (an ESLint rule and
 *   tests/unit/security/secret-key-readers.test.ts fail on any other importer);
 * - every call there comes after the owner's database step, which checks the owner, the
 *   fresh code and the fields again and writes the log row first: if the database
 *   refuses, the key is never read;
 * - a client is made per call, keeps no session and is never returned; the key is never
 *   logged, and the answers carry a short code only (never an email or a message).
 */

export type AuthAdminResult = { ok: true; userId: string | null } | { ok: false; code: string };

/** A short code for the log and the database ("auth:429", "auth:user_banned"), never a message. */
const codeOf = (error: { code?: unknown; status?: unknown } | null | undefined) =>
  `auth:${String(error?.code ?? error?.status ?? "error")}`.replace(/[^A-Za-z0-9_:.-]/g, "").slice(0, 30);

/** "Blocked" for good: a ban of about 100 years. Lifted with "none". */
const BLOCKED = "876000h";
const TIMEOUT_MS = 8_000;

function client() {
  const url = adminEnv().supabaseUrl;
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) throw new Error("auth-admin-not-configured");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    // A slow Auth server fails after 8 seconds; the screen then says what to retry.
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }) },
  });
}

async function safely(run: () => Promise<AuthAdminResult>): Promise<AuthAdminResult> {
  try {
    return await run();
  } catch (err) {
    const name = err instanceof Error ? err.name : "error";
    return { ok: false, code: name === "TimeoutError" ? "auth:timeout" : "auth:exception" };
  }
}

/**
 * Supabase's own "Invite user" email (the template in docs/08-SETUP.md): a new account,
 * or the same unconfirmed account again (Auth sends a new link). Answers the account's id.
 */
export function inviteUser(email: string): Promise<AuthAdminResult> {
  return safely(async () => {
    const { data, error } = await client().auth.admin.inviteUserByEmail(email);
    return error ? { ok: false, code: codeOf(error) } : { ok: true, userId: data.user?.id ?? null };
  });
}

/** Blocks the account's sign-in (a removed or withdrawn person). The account stays (R4). */
export function banUser(userId: string): Promise<AuthAdminResult> {
  return safely(async () => {
    const { error } = await client().auth.admin.updateUserById(userId, { ban_duration: BLOCKED });
    return error ? { ok: false, code: codeOf(error) } : { ok: true, userId };
  });
}

/** Lifts the block (a restored person). */
export function unbanUser(userId: string): Promise<AuthAdminResult> {
  return safely(async () => {
    const { error } = await client().auth.admin.updateUserById(userId, { ban_duration: "none" });
    return error ? { ok: false, code: codeOf(error) } : { ok: true, userId };
  });
}
