import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The daily job (docs/admin-v2-plan.md L1, Stage 8): its token is Vercel's CRON_SECRET,
 * which arrives with the cron call; the app never reads that variable (the guard on
 * 'SECRET' in tests/unit/security/secret-key-readers.test.ts holds unchanged). Its
 * variables are read in one module, used by the job only, reached only from
 * /cron/daily, and never from a page or a browser bundle.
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

describe("the daily job's variables", () => {
  it("CRON_SECRET is never read by the app", () => {
    expect(using(/CRON_SECRET/)).toEqual([]);
  });

  it("the owner's address for the Monday email is read in the job's variables module only", () => {
    // The launch guard names it too (owner decision 2026-12-13): it only checks that it is set.
    expect(using(/CHAIN_HEAD_EMAIL/)).toEqual(["src/lib/forms/launch-guard.ts", "src/lib/jobs/env.ts"]);
    const guard = code(path.join(SRC, "lib/forms/launch-guard.ts"));
    expect(guard).not.toMatch(/\bimport\b|fetch\(|console\.|createClient/);
  });

  it("the variables module is used by the job only, and the job by /cron/daily only", () => {
    expect(using(/from\s+["']@\/lib\/jobs\/env["']/)).toEqual(["src/lib/jobs/daily.ts"]);
    for (const f of ["env.ts", "daily.ts"])
      expect(code(path.join(SRC, "lib/jobs", f)), f).not.toMatch(/from\s+["']\.\.?\//);
    expect(using(/["'][^"']*jobs\/daily["']/)).toEqual(["src/app/cron/daily/route.ts"]);
    for (const f of ["env.ts", "daily.ts"])
      expect(code(path.join(SRC, "lib/jobs", f)), f).toMatch(/^import "server-only";/);
  });

  it("the job never names the secret key, and no browser code reaches it", () => {
    for (const f of [
      ...all.filter((f) => rel(f).startsWith("src/lib/jobs/")),
      path.join(SRC, "app/cron/daily/route.ts"),
    ]) {
      expect(code(f), rel(f)).not.toMatch(/SUPABASE_SECRET_KEY|supabaseSecret|service_role/);
    }
    const client = all.filter((f) => /^\s*["']use client["']/.test(fs.readFileSync(f, "utf8")));
    for (const f of client) expect(code(f), rel(f)).not.toMatch(/@\/lib\/jobs\//);
  });
});
