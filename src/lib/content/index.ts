/**
 * Content for the site's pages and layout. Server-only, static: everything comes
 * from static JSON imports, so reading content never touches the file system or
 * the network while a page renders (`docs/00-PERFORMANCE.md`).
 */
import "server-only";
import imageManifest from "./generated/images.json";
import { parseContent } from "./parse";
import { registry } from "./registry";
import {
  assertLaunchable,
  parseContentMode,
  prepareGlobal,
  preparePage,
  type ContentMode,
  type GlobalContent,
  type PreparedPage,
  type RuleContext,
} from "./rules";
import { type PageKey, type ServiceSlug } from "./schema";

const content = parseContent(registry);
const images: ReadonlySet<string> = new Set(imageManifest as string[]);

/** `CONTENT_MODE`: `preview` (default) or `production`. Anything else throws. */
export function getContentMode(): ContentMode {
  return parseContentMode(process.env.CONTENT_MODE);
}

function context(): RuleContext {
  return { mode: getContentMode(), site: content.site, imageExists: (file) => images.has(file) };
}

/** Values shown on every page: top bar, header, footer, CTA band, schema. */
export function getSite(): GlobalContent {
  const ctx = context();
  const { value, findings } = prepareGlobal(content.site, ctx);
  assertLaunchable(ctx.mode, findings, "site.json");
  return value;
}

export function getPage(key: PageKey): PreparedPage {
  const ctx = context();
  const page = preparePage(key, content.pages[key], ctx);
  assertLaunchable(ctx.mode, page.findings, `content/pages/${key}.json`);
  return page;
}

export function getServicePage(slug: ServiceSlug): PreparedPage {
  return getPage(`services/${slug}`);
}

export { PAGE_KEYS, SERVICE_SLUGS, type PageKey, type ServiceSlug } from "./schema";
export { splitTodos, type ContentMode, type GlobalContent, type PreparedPage, type PreparedSection } from "./rules";
