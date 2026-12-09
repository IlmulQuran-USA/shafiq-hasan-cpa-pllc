/**
 * The admin's settings, read on each request (the admin is never prerendered). None
 * is a secret: the project URL and the publishable key are public by design, and the
 * admin sign-in's Turnstile secret lives only in the Supabase dashboard (Supabase
 * verifies the token). SUPABASE_SECRET_KEY is never read here: the admin uses the
 * signed-in staff member's own session and RLS (docs/04-ARCHITECTURE.md "Admin").
 */
export function adminEnv() {
  const read = (name: string) => process.env[name]?.trim() || null;
  return {
    supabaseUrl: read("NEXT_PUBLIC_SUPABASE_URL"),
    publishableKey: read("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
    turnstileSiteKey: read("NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY"),
  };
}

export class AdminNotConfigured extends Error {
  constructor() {
    super("admin-not-configured");
    this.name = "AdminNotConfigured";
  }
}

/** The Supabase URL and publishable key, or an error that names nothing secret. */
export function supabaseConfig() {
  const { supabaseUrl, publishableKey } = adminEnv();
  if (!supabaseUrl || !publishableKey) throw new AdminNotConfigured();
  return { url: supabaseUrl, key: publishableKey };
}
