import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The visit counter's token (docs/admin-v2-plan.md G2, L7): read only in src/lib/visits/,
 * reached only from the /v route and the lead form's action (a stored lead's country, Admin
 * v3), and never from a page or a browser bundle. The counter
 * never touches the secret key.
 */

const SRC = path.join(process.cwd(), "src");
function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(e.name) ? [p] : [];
  });
}
const code = (file: string) =>
  fs
    .readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const rel = (file: string) => path.relative(process.cwd(), file).split(path.sep).join("/");
const all = files(SRC);
const using = (pattern: RegExp) =>
  all
    .filter((f) => pattern.test(code(f)))
    .map(rel)
    .sort();

describe("who can reach VISIT_TOKEN", () => {
  it("only the counter's variables module reads it (and its launch guard, which checks it is set)", () => {
    expect(using(/VISIT_TOKEN/)).toEqual(["src/lib/visits/env.ts", "src/lib/visits/launch-guard.ts"]);
  });

  it("the variables module is used only by the writer, and the writer only by the /v route", () => {
    // The counter's modules import each other by the alias only, so this list is complete.
    const importers = (mod: string) => using(new RegExp(`from\\s+["']@/lib/visits/${mod}["']`));
    const visits = all.filter((f) => rel(f).startsWith("src/lib/visits/"));
    for (const f of visits) expect(code(f), rel(f)).not.toMatch(/from\s+["']\.\.?\/(?![^"']*\.json["'])/);
    expect(importers("env")).toEqual(["src/lib/visits/record.ts"]);
    // The writer: the /v route (page views) and the lead form's action (a stored lead's
    // country, Admin v3). Both call it after the answer has gone; neither reads the token.
    expect(importers("record")).toEqual(["src/actions/submit-lead.ts", "src/app/v/route.ts"]);
    for (const f of ["env.ts", "record.ts", "request.ts", "visitor.ts"]) {
      expect(code(path.join(SRC, "lib/visits", f)), f).toMatch(/^import "server-only";/);
    }
  });

  it("the browser's code (the beacon) takes only the source rules from src/lib/visits/", () => {
    const client = all.filter((f) => /^\s*["']use client["']/.test(fs.readFileSync(f, "utf8")));
    const imports = client.flatMap((f) =>
      [...code(f).matchAll(/from\s+["'](@\/lib\/visits\/[^"']+)["']/g)].map((m) => `${rel(f)} ${m[1]}`),
    );
    expect(imports).toEqual(["src/components/layout/visit-beacon.tsx @/lib/visits/source"]);
    expect(code(path.join(SRC, "lib/visits/source.ts"))).not.toMatch(/process\.env|server-only|import /);
  });

  it("nothing in the counter names the secret key", () => {
    const counter = all.filter((f) => rel(f).startsWith("src/lib/visits/") || rel(f).startsWith("src/app/v/"));
    expect(counter.length).toBeGreaterThan(5);
    for (const f of counter) expect(code(f), rel(f)).not.toMatch(/SECRET/);
  });
});
