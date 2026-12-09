import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/*
 * Every var(--x) in the admin's stylesheet must be a custom property the page really
 * has. Tailwind's `@theme inline` block is not written out as CSS variables, so a
 * token from there is empty at runtime and the rule silently falls back (white text on
 * the selected filter came out dark, and headings lost their font).
 */
const globals = readFileSync("src/app/globals.css", "utf8");
const inline = /@theme inline\s*\{([\s\S]*?)\n\}/.exec(globals)?.[1] ?? "";
const defined = new Set([...globals.replace(inline, "").matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

describe("admin.css tokens", () => {
  it("uses only custom properties that exist on the page", () => {
    const css = readFileSync("src/app/admin/admin.css", "utf8");
    const local = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    const used = [...new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))];
    expect(inline).not.toBe("");
    expect(used.filter((name) => !defined.has(name) && !local.has(name))).toEqual([]);
  });
});
