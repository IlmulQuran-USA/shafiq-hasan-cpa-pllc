import "server-only";

/**
 * The counter's variables, read per request by its writer (src/lib/visits/record.ts:
 * the /v route, and the lead form's action for a stored lead's country). VISIT_TOKEN is
 * read here and nowhere else in the app (tests/unit/security/visit-token-readers.test.ts).
 * It is never logged, returned or sent anywhere but to record_visit and
 * record_lead_country, whose database keeps
 * only its SHA-256 (docs/admin-v2-plan.md G2, L7). The publishable key is the public
 * one: the counter never uses the secret key. Each variable by its own name (no
 * computed reads: tests/unit/security/secret-key-readers.test.ts).
 */
export function visitEnv() {
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null,
    key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || null,
    token: process.env.VISIT_TOKEN?.trim() || null,
  };
}
