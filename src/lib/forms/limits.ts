/**
 * Length limits of the lead form fields (CLAUDE.md §5). The form sets them as
 * `maxLength` so the browser stops typing there; the Phase 4 Server Action must use
 * the same numbers in its Zod schema, so it imports them from here.
 */
export const FIELD_LIMITS = {
  name: 100,
  company: 150,
  email: 254,
  phone: 30,
  message: 2000,
} as const;

/** Value of the hidden `form` field, stored as `leads.form` (docs/02-SITE-STRUCTURE.md "Forms"). */
export const FORM_NAMES = { full: "contact", short: "home", callback: "callback" } as const;
