import path from "node:path";

/*
 * The lead forms send through three outside services. In e2e they are answered by
 * `tests/e2e/stubs/outside-services.mjs`, preloaded into the server process, so no
 * test sends a real email, calls Cloudflare, or writes to the real database. These
 * values point the app at the stubs; they are not keys. The Turnstile pair is
 * Cloudflare's documented testing pair ("always passes"); the production build
 * refuses it (src/lib/forms/launch-guard.ts).
 */
export const STUB_LOG = path.join(process.cwd(), ".e2e-stub", "outside-services.jsonl");
/** Cloudflare's testing sitekey: also needed at build time (`npm run build`), CI sets it. */
export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";
// Cloudflare's published testing secret (always passes); not a real credential.
const TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA";
export const TURNSTILE_DUMMY_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";
/** The made-up sign-in phrase of every person in the Supabase stand-in (stubs/supabase-admin.mjs). */
export const STUB_STAFF_PHRASE = "Correct-Horse-9!";

/**
 * The daily job's stand-in token (Stage 8): the stand-in database keeps its SHA-256, and
 * tests/e2e/cron.spec.ts sends it as Vercel's cron call would. Made up for the tests,
 * not a key (the real one is Vercel's CRON_SECRET).
 */
export const STUB_JOB_TOKEN = "stand-in-daily-job-".repeat(3);

export const formEnv = {
  NODE_OPTIONS: "--import ./tests/e2e/stubs/outside-services.mjs",
  STUB_LOG,
  NEXT_PUBLIC_SUPABASE_URL: "http://supabase.stub.test",
  // The admin uses the publishable key with the staff member's own session (stub).
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "stub-publishable-key",
  // The admin sign-in's own Turnstile widget: Cloudflare's testing sitekey here too.
  NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY: TURNSTILE_TEST_SITE_KEY,
  SUPABASE_SECRET_KEY: "stub-secret",
  RESEND_API_KEY: "stub-resend-key",
  LEADS_FROM_EMAIL: "Website <leads@example.test>",
  LEADS_NOTIFY_EMAIL: "inbox@example.test",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: TURNSTILE_TEST_SITE_KEY,
  TURNSTILE_SECRET_KEY: TURNSTILE_TEST_SECRET,
  // Stage 8: the Monday record email's address, and the stand-in job token for the stubs.
  CHAIN_HEAD_EMAIL: "owner@example.test",
  STUB_JOB_TOKEN,
};
