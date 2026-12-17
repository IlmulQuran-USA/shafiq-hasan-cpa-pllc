import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/* DESIGN.md is the source of the design tokens; globals.css must match it exactly,
   and components may use only tokens, never raw color values. */

const root = process.cwd();
const design = readFileSync(join(root, "DESIGN.md"), "utf8");
const css = readFileSync(join(root, "src/app/globals.css"), "utf8");

/*
 * DESIGN.md section 14 holds the admin's chart colors. They live in the admin's own
 * stylesheet, never in globals.css (no public page carries them), so they are checked
 * there, as strictly; every other section's tokens are checked in globals.css.
 */
const ADMIN_SECTION = design.indexOf("\n## 14. Admin");
const sitewide = ADMIN_SECTION < 0 ? design : design.slice(0, ADMIN_SECTION);
const adminSection = ADMIN_SECTION < 0 ? "" : design.slice(ADMIN_SECTION);
const adminCss = readFileSync(join(root, "src/app/admin/admin.css"), "utf8");

/** Every `| \`--token\` | value |` row of DESIGN.md's tables, section 14 left out. */
function designTokens(): [string, string][] {
  const rows = [...sitewide.matchAll(/^\|\s*`(--[\w-]+)`\s*\|\s*([^|]+?)\s*\|/gm)];
  return rows.map((m) => [m[1], m[2].replace(/`/g, "").trim()]);
}

/** Every `--adm-*` token of section 14's tables with its color (`| \`--adm-x\` | \`#123456\` |`). */
function adminTokens(): [string, string][] {
  const rows = [...adminSection.matchAll(/\|\s*`(--adm-[\w-]+)`\s*\|\s*`?(#[0-9a-f]{6})`?\s*\|/gi)];
  return rows.map((m) => [m[1], m[2]]);
}

/** The first declaration of `name` in globals.css (later ones are reduced-motion overrides). */
function cssValue(name: string, source = css): string | undefined {
  const m = source.match(new RegExp(`(?<![\\w-])${name}\\s*:\\s*([^;]+);`));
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

describe("DESIGN.md section 14: the admin's chart colors", () => {
  const tokens = adminTokens();

  it("finds the status colors, the category palette and the blue scale", () => {
    const names = tokens.map(([n]) => n);
    for (const s of ["new", "contacted", "booked", "closed", "spam"]) expect(names).toContain(`--adm-st-${s}`);
    for (const c of ["1", "2", "3", "4", "5", "6", "7", "8", "none"]) expect(names).toContain(`--adm-cat-${c}`);
    for (const s of ["1", "2", "3", "4", "5", "6", "7"]) expect(names).toContain(`--adm-seq-${s}`);
    expect(names).toContain("--adm-funnel-1");
    expect(names).toContain("--adm-map-land");
  });

  it("the owner's colors, exactly (Admin v3, 2026-12-17)", () => {
    const value = Object.fromEntries(tokens.map(([n, v]) => [n, v.toLowerCase()]));
    expect(["1", "2", "3", "4", "5", "6", "7", "8"].map((c) => value[`--adm-cat-${c}`])).toEqual(
      ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
    );
    expect(value["--adm-cat-none"]).toBe("#64748b");
    expect(["new", "contacted", "booked", "closed", "spam"].map((s) => value[`--adm-st-${s}`])).toEqual(
      ["#257de0", "#f2a600", "#008a17", "#64748b", "#ec4647"],
    );
    expect(["1", "2", "3", "4", "5", "6", "7"].map((s) => value[`--adm-seq-${s}`])).toEqual(
      ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"],
    );
    expect(value["--adm-funnel-1"]).toBe("#84b9f3");
    expect(value["--adm-map-land"]).toBe("#cbd5e1");
  });

  it.each(tokens)("admin.css declares %s as %s", (name, value) => {
    expect(cssValue(name, adminCss), `${name} is missing from admin.css`).toBeDefined();
    expect(norm(cssValue(name, adminCss)!)).toBe(norm(value));
  });

  it("the error red is not a category color: it stays for Spam and errors", () => {
    const error = cssValue("--error");
    expect(error).toBeDefined();
    const categories = tokens.filter(([name]) => name.startsWith("--adm-cat-"));
    expect(categories.length).toBe(9);
    for (const [name, value] of categories) expect(norm(value), name).not.toBe(norm(error!));
  });

  it("no public stylesheet declares them", () => {
    expect(css).not.toMatch(/--adm-/);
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

  // In admin.css, only the declarations of section 14's tokens, each with DESIGN.md's exact value.
  const declared = new Set(adminTokens().map(([name, value]) => norm(`${name}: ${value};`)));
  const allowed = (file: string, line: string) => file === "src/app/admin/admin.css" && declared.has(norm(line.trim()));

  it.each(sources)("%s uses tokens only", (file) => {
    const hits = readFileSync(join(root, file), "utf8")
      .split("\n")
      .map((line, i) => [i + 1, allowed(file, line) ? undefined : line.match(COLOR)?.[0]] as const)
      .filter(([, hit]) => hit);
    expect(hits, `raw color values in ${file}`).toEqual([]);
  });

  it("the retired red brand is gone from src/", () => {
    const red = files(join(root, "src")).filter((f) => /910508/i.test(readFileSync(f, "utf8")));
    expect(red).toEqual([]);
  });
});

describe("placeholder text (owner, 2026-12-17: every field shows an example)", () => {
  /** WCAG 2 relative luminance of a #rrggbb color. */
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const s = parseInt(hex.slice(i, i + 2), 16) / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  it("fields draw their placeholder in --text-muted on --bg-primary, at 4.5:1 or more (WCAG 1.4.3)", () => {
    const rule = css.match(/\.field-control::placeholder\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toMatch(/color:\s*var\(--text-muted\)/);
    expect(cssValue("--text-muted")).toBe("#64748B");
    expect(cssValue("--bg-primary")).toBe("#FFFFFF");
    expect(ratio(cssValue("--text-muted")!, cssValue("--bg-primary")!)).toBeGreaterThanOrEqual(4.5);
    // The admin's fields keep the same background (it does not redefine it).
    expect(adminCss).not.toMatch(/--bg-primary\s*:/);
  });
});
