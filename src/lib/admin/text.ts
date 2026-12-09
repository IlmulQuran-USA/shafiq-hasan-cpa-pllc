import text from "../../../content/admin.json";

/**
 * Every text of the admin (content/admin.json). Outside the public content gate; the
 * firm reviews it like the rest of the site's text. Imported only by admin files, so
 * it never reaches a public page (tests/e2e/admin-scope.spec.ts).
 */
export const adminText = text;
export type AdminText = typeof text;
