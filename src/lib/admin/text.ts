import text from "../../../content/admin.json";
import site from "../../../content/site.json";

/**
 * Every text of the admin (content/admin.json). Outside the public content gate; the
 * firm reviews it like the rest of the site's text. Imported only by admin files, so
 * it never reaches a public page (tests/e2e/admin-scope.spec.ts).
 */
export const adminText = text;
export type AdminText = typeof text;

/** The firm's name, from the one place it is written (content/site.json). */
export const firmName = site.business.name;

/** The site's address (content/site.json), for links in the admin's emails (P3). */
export const siteDomain = site.site.domain;
