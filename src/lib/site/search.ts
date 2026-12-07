/**
 * Site search over page titles and descriptions (docs/02-SITE-STRUCTURE.md "Search").
 * The index is built at build time (src/app/search-index.json/route.ts); matching
 * runs in the browser. Pure functions, no dependencies.
 */

export interface SearchEntry {
  href: string;
  title: string;
  description: string;
}

export interface IndexablePage {
  href: string;
  title: string;
  description: string;
  noindex: boolean;
}

/** The firm's name after " | " in page titles is the same on every page: leave it out. */
const shortTitle = (title: string) => title.split(" | ")[0].trim();

export function buildSearchIndex(pages: IndexablePage[]): SearchEntry[] {
  return pages
    .filter((p) => !p.noindex)
    .map((p) => ({ href: p.href, title: shortTitle(p.title), description: p.description.trim() }));
}

/** Lower case, accents removed, "&" read as "and". */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ");
}

/**
 * Pages whose title or description contains every word of the query. Pages that
 * match more words in the title come first; otherwise the index order is kept.
 */
export function matchPages(query: string, index: SearchEntry[], limit = 8): SearchEntry[] {
  const words = normalize(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length === 0) return [];
  return index
    .map((entry, order) => {
      const title = normalize(entry.title);
      const all = `${title} ${normalize(entry.description)}`;
      if (!words.every((w) => all.includes(w))) return null;
      return { entry, order, score: words.filter((w) => title.includes(w)).length };
    })
    .filter((m) => m !== null)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map((m) => m.entry);
}
