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
export const TURNSTILE_DUMMY_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";

export const formEnv = {
  NODE_OPTIONS: "--import ./tests/e2e/stubs/outside-services.mjs",
  STUB_LOG,
  NEXT_PUBLIC_SUPABASE_URL: "http://supabase.stub.test",
  SUPABASE_SECRET_KEY: "stub-supabase-secret",
  RESEND_API_KEY: "stub-resend-key",
  LEADS_FROM_EMAIL: "Website <leads@example.test>",
  LEADS_NOTIFY_EMAIL: "inbox@example.test",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: TURNSTILE_TEST_SITE_KEY,
  TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
};
