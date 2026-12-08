/**
 * Launch guard for the lead forms (docs/09-LAUNCH-CHECKLIST.md). With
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
