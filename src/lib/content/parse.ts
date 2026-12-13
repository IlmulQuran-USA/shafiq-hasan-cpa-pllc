/**
 * Validates the raw content against the Zod schemas and the cross-file rules.
 * Any problem throws a `ContentError`, which fails the build in both modes.
 */
import { z } from "zod";
import { industryNames } from "./industries";
import type { RawContent } from "./registry";
import { ContentError, resolveVars } from "./rules";
import { PAGE_KEYS, PageSchema, SiteSchema, type Page, type PageKey, type Site } from "./schema";

export interface Content {
  site: Site;
  pages: Record<PageKey, Page>;
}

/** Calls `fn` on every string in `value`, with its JSON path. */
function eachString(value: unknown, path: string, fn: (s: string, path: string) => void): void {
  if (typeof value === "string") fn(value, path);
  else if (Array.isArray(value)) value.forEach((v, i) => eachString(v, `${path}[${i}]`, fn));
  else if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) eachString(v, path ? `${path}.${k}` : k, fn);
  }
}

export function parseContent(raw: RawContent): Content {
  const problems: string[] = [];

  const siteResult = SiteSchema.safeParse(raw.site);
  if (!siteResult.success) problems.push(`content/site.json:\n${z.prettifyError(siteResult.error)}`);

  const pages = {} as Record<PageKey, Page>;
  for (const key of PAGE_KEYS) {
    const result = PageSchema.safeParse(raw.pages[key]);
    if (result.success) pages[key] = result.data;
    else problems.push(`content/pages/${key}.json:\n${z.prettifyError(result.error)}`);
  }

  if (problems.length > 0) throw new ContentError(problems.join("\n\n"));
  const site = siteResult.data as Site;

  // Industry names in `icon_grid.only` must exist in site.json → industries.
  const industries = new Set(industryNames(site.industries));
  for (const key of PAGE_KEYS) {
    pages[key].sections.forEach((section, i) => {
      if (section.type !== "icon_grid" || !section.only) return;
      for (const name of section.only) {
        if (!industries.has(name)) {
          problems.push(
            `content/pages/${key}.json sections[${i}].only: "${name}" is not in site.json → industries.`,
          );
        }
      }
    });
  }

  // Every variable must resolve and every marker must be well formed.
  const check = (file: string) => (s: string, path: string) => {
    try {
      resolveVars(s, site);
    } catch (e) {
      problems.push(`${file} ${path}: ${(e as Error).message}`);
    }
  };
  eachString(site, "", check("content/site.json"));
  for (const key of PAGE_KEYS) eachString(pages[key], "", check(`content/pages/${key}.json`));

  if (problems.length > 0) throw new ContentError(problems.join("\n"));
  return { site, pages };
}
