import "server-only";

import { adminEnv } from "@/lib/admin/env";

/**
 * The daily job's variables, read per call by /cron/daily only. The job uses the
 * publishable key (the public one), never the secret key: the database lets it in only
 * with the job's own token, which arrives with Vercel's cron call and is never stored
 * or read here (docs/admin-v2-plan.md L1, L7). CHAIN_HEAD_EMAIL is the owner's address
 * for the Monday email. The project URL and the publishable key come from the admin's
 * settings, read on each call (a NEXT_PUBLIC_ name written as process.env.NAME would be
 * fixed into the build). The others by their own names (no computed reads:
 * tests/unit/security/secret-key-readers.test.ts); nothing here is logged.
 */
export function jobEnv() {
  const { supabaseUrl, publishableKey } = adminEnv();
  return {
    url: supabaseUrl,
    key: publishableKey,
    resendKey: process.env.RESEND_API_KEY?.trim() || null,
    from: process.env.LEADS_FROM_EMAIL?.trim() || null,
    to: process.env.CHAIN_HEAD_EMAIL?.trim() || null,
  };
}
