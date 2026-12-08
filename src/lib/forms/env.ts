import "server-only";

/**
 * The form variables, read when a form is sent (never at build time, never on a page
 * visit). A missing value is reported by name only. Secrets stay in this module's
 * callers, which are all `server-only`; nothing here is logged.
 */
export function formEnv() {
  const read = (name: string) => process.env[name]?.trim() || null;
  return {
    supabaseUrl: read("NEXT_PUBLIC_SUPABASE_URL"),
    supabaseSecret: read("SUPABASE_SECRET_KEY"),
    resendKey: read("RESEND_API_KEY"),
    from: read("LEADS_FROM_EMAIL"),
    notify: read("LEADS_NOTIFY_EMAIL"),
    turnstileSecret: read("TURNSTILE_SECRET_KEY"),
  };
}
