import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/*
 * Every public route of the site, from the content files (one JSON per page,
 * docs/02-SITE-STRUCTURE.md "Routes"), plus the 404 page at an unknown address. The
 * SEO, accessibility and Lighthouse checks all walk this list, so a new page is
 * covered the day its JSON is added (tests/e2e/seo.spec.ts checks the list against
 * lighthouserc.json).
 */

export type PageJson = { title: string; description: string; noindex?: boolean; no_cta?: boolean };
export type PublicRoute = { path: string; key: string; json: PageJson; status: 200 | 404 };

const PAGES_DIR = path.join(process.cwd(), "content/pages");
const read = (file: string) => JSON.parse(readFileSync(path.join(PAGES_DIR, file), "utf8")) as PageJson;

const keys = [
  ...readdirSync(PAGES_DIR).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")),
  ...readdirSync(path.join(PAGES_DIR, "services")).filter((f) => f.endsWith(".json")).map((f) => `services/${f.replace(/\.json$/, "")}`),
].sort();

export const PUBLIC_ROUTES: PublicRoute[] = keys.map((key) =>
  key === "404"
    ? { path: "/no-such-page", key, json: read("404.json"), status: 404 }
    : { path: key === "index" ? "/" : `/${key}`, key, json: read(`${key}.json`), status: 200 },
);

/** The developer pages: public in preview, 404 on the live site (src/app/(site)/dev/dev-only.ts). */
export const DEV_ROUTES = ["/dev/components", "/dev/components/transition"];

/** `{{TODO: …}}` removed, as the site does for titles and descriptions (docs/03-CONTENT.md). */
export const stripTodo = (text: string) => text.replace(/\{\{\s*TODO\s*:[^}]*\}\}/g, "").replace(/\s+/g, " ").trim();

export const site = JSON.parse(readFileSync(path.join(process.cwd(), "content/site.json"), "utf8"));
export const DOMAIN: string = site.site.domain.replace(/\/+$/, "");
