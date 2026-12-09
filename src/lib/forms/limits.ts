/**
 * Length limits of the lead form fields (CLAUDE.md §5). The form sets them as
 * `maxLength` so the browser stops typing there, and the shared Zod schema
 * (`schema.ts`) enforces the same numbers on the server. Each one is at or under the
 * matching check in the `leads` table (supabase/migrations/…_init_leads.sql), so a
 * lead that passes the schema always fits the table: email 200 (table 200), phone 30
 * (table 50), message 2,000 (table 5,000).
 */
export const FIELD_LIMITS = {
  name: 100,
  company: 150,
  email: 200,
  phone: 30,
  message: 2000,
} as const;

/** Value of the hidden `form` field, stored as `leads.form` (docs/02-SITE-STRUCTURE.md "Forms"). */
export const FORM_NAMES = { full: "contact", short: "home", callback: "callback" } as const;

export type FormVariant = keyof typeof FORM_NAMES;
export type FormName = (typeof FORM_NAMES)[FormVariant];

/**
 * The Turnstile `action` of each form: the widget sends it, and the server accepts a
 * token only for the form it was made for (src/lib/forms/turnstile.ts).
 */
export const turnstileAction = (form: FormName) => `lead-${form}` as const;

/** A form sent sooner than this after the page showed it is treated as a bot (docs/04). */
export const MIN_FILL_MS = 3000;

/** Turnstile tokens are at most 2,048 characters (Cloudflare, server-side validation). */
export const TOKEN_MAX = 2048;
