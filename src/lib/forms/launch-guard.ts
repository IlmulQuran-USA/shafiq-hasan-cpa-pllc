/**
 * Launch guard for the lead forms, the staff admin and the daily job (docs/09-LAUNCH-CHECKLIST.md). With
 * CONTENT_MODE=production the content gate (`scripts/check-content.ts`, run before
 * every build) refuses the build when a form variable is missing or a Cloudflare
 * Turnstile testing key is in use, so a live site can never take leads it cannot
 * deliver or check. No `server-only` here: the gate imports it from Node.
 *
 * It reports variable names only, never their values.
 */

/** Every variable the forms need (docs/04-ARCHITECTURE.md "Environment variables"). */
export const FORM_ENV = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SECRET_KEY",
  "RESEND_API_KEY",
  "LEADS_FROM_EMAIL",
  "LEADS_NOTIFY_EMAIL",
  "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
  "TURNSTILE_SECRET_KEY",
] as const;

/**
 * Cloudflare's documented Turnstile testing keys
 * (developers.cloudflare.com/turnstile/troubleshooting/testing/): sitekeys `1x…AA`,
 * `2x…AB`, `1x…BB`, `2x…BB`, `3x…FF` and secret keys `1x…AA`, `2x…AA`, `3x…AA`. The
 * pattern also catches any other key of that dummy shape: a digit, "x", only zeros,
 * then two letters.
 */
export const TURNSTILE_TEST_KEY = /^[0-9]x0+[A-Z]{2}$/;

export function formEnvProblems(env: Record<string, string | undefined>): string[] {
  const problems: string[] = [];
  for (const name of FORM_ENV) {
    if (!env[name]?.trim()) problems.push(`${name} is not set (lead forms).`);
  }
  for (const name of ["NEXT_PUBLIC_TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"] as const) {
    const value = env[name]?.trim();
    if (value && TURNSTILE_TEST_KEY.test(value)) {
      problems.push(`${name} is a Cloudflare Turnstile testing key; use the site's real key.`);
    }
  }
  return problems;
}

/** What the staff admin needs on top of the forms (docs/04-ARCHITECTURE.md "Environment variables"). */
export const ADMIN_ENV = ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY"] as const;

/** A hosted Supabase project's address: https://<project ref>.supabase.co, nothing else. */
export const SUPABASE_PROJECT_URL = /^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/;

/**
 * The admin's part of the launch guard. The Supabase address must be the hosted
 * project, so a build pointed at a local stand-in (tests/e2e/stubs) can never ship.
 */
export function adminEnvProblems(env: Record<string, string | undefined>): string[] {
  const problems: string[] = [];
  for (const name of ADMIN_ENV) {
    if (!env[name]?.trim()) problems.push(`${name} is not set (staff admin).`);
  }
  const siteKey = env.NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY?.trim();
  if (siteKey && TURNSTILE_TEST_KEY.test(siteKey)) {
    problems.push("NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY is a Cloudflare Turnstile testing key; use the admin widget's real key.");
  }
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (url && !SUPABASE_PROJECT_URL.test(url)) {
    problems.push("NEXT_PUBLIC_SUPABASE_URL is not a hosted Supabase project address (https://<project ref>.supabase.co).");
  }
  return problems;
}

/**
 * The daily job's part (docs/runbooks/daily-job.md; owner decision 2026-12-13): the
 * Monday record email needs an address, so a production build refuses to run without
 * CHAIN_HEAD_EMAIL. Without it the job would still delete the old visitor codes, but the
 * chains' fingerprints would never leave the database.
 */
export const JOB_ENV = ["CHAIN_HEAD_EMAIL"] as const;

export function jobEnvProblems(env: Record<string, string | undefined>): string[] {
  return JOB_ENV.filter((name) => !env[name]?.trim()).map((name) => `${name} is not set (daily job).`);
}
