import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/* DESIGN.md is the source of the design tokens; globals.css must match it exactly,
   and components may use only tokens, never raw color values. */

const root = process.cwd();
const design = readFileSync(join(root, "DESIGN.md"), "utf8");
const css = readFileSync(join(root, "src/app/globals.css"), "utf8");

/** Every `| \`--token\` | value |` row of DESIGN.md's tables. */
function designTokens(): [string, string][] {
  const rows = [...design.matchAll(/^\|\s*`(--[\w-]+)`\s*\|\s*([^|]+?)\s*\|/gm)];
  return rows.map((m) => [m[1], m[2].replace(/`/g, "").trim()]);
}

/** The first declaration of `name` in globals.css (later ones are reduced-motion overrides). */
function cssValue(name: string): string | undefined {
  const m = css.match(new RegExp(`(?<![\\w-])${name}\\s*:\\s*([^;]+);`));
  return m?.[1].trim();
}

const norm = (v: string) => v.replace(/\s+/g, " ").toLowerCase();

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

describe("DESIGN.md tokens", () => {
  const tokens = designTokens();

  it("finds the token tables of §3, §6 and §9", () => {
    const names = tokens.map(([n]) => n);
    expect(names).toContain("--color-primary");
    expect(names).toContain("--focus-inverse");
    expect(names).toContain("--shadow");
    expect(names).toContain("--stagger");
    expect(tokens.length).toBeGreaterThanOrEqual(34);
  });

  it.each(designTokens())("globals.css declares %s as %s", (name, value) => {
    expect(cssValue(name), `${name} is missing from globals.css`).toBeDefined();
    expect(norm(cssValue(name)!)).toBe(norm(value));
  });
});

describe("no loose colors", () => {
  // The create-next-app home page is replaced in Phase 3; until then it keeps its colors.
  const EXEMPT = new Set(["src/app/globals.css", "src/app/(site)/page.tsx"]);
  const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color-mix)\(/i;

  const sources = [...files(join(root, "src/components")), ...files(join(root, "src/app"))]
    .filter((f) => /\.(tsx?|css)$/.test(f))
    .map((f) => relative(root, f).split(sep).join("/"))
    .filter((f) => !EXEMPT.has(f));

  it.each(sources)("%s uses tokens only", (file) => {
    const hits = readFileSync(join(root, file), "utf8")
      .split("\n")
      .map((line, i) => [i + 1, line.match(COLOR)?.[0]] as const)
      .filter(([, hit]) => hit);
    expect(hits, `raw color values in ${file}`).toEqual([]);
  });

  it("the retired red brand is gone from src/", () => {
    const red = files(join(root, "src")).filter((f) => /910508/i.test(readFileSync(f, "utf8")));
    expect(red).toEqual([]);
  });
});
