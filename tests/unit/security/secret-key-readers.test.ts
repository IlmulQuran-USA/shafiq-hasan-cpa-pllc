import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The Supabase secret key opens Supabase's Auth admin API (change any password, remove
 * any authenticator), so it equals the owner's account (docs/admin-v2-plan.md, D). This
 * test lists every place in src/ that can reach it. A new reader fails here and must be
 * added on purpose, with its guard, in the same pull request.
 */

const SRC = path.join(process.cwd(), "src");

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(e.name) ? [p] : [];
  });
}

/** The file's code without comments (block and line), so a mention in a comment does not count. */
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

describe("who can reach SUPABASE_SECRET_KEY", () => {
  // Stage 5 (D): the Team page's Auth admin module is the one new reader.
  const READERS = ["src/lib/forms/env.ts", "src/lib/forms/launch-guard.ts", "src/lib/team/auth-admin.ts"];

  it("only the form variables module and the team's Auth admin module name it (and the launch guard, which checks it is set)", () => {
    expect(using(/SUPABASE_SECRET_KEY/)).toEqual(READERS);
  });

  it("no other file can build the name: 'SECRET' appears only in the same three files", () => {
    expect(using(/SECRET/)).toEqual(READERS);
  });

  it("variables read by a computed name, or the whole environment passed on, only where listed", () => {
    // A computed read (process.env[name]) could reach the key without naming it.
    expect(using(/process\.env\s*\[/)).toEqual(["src/lib/admin/env.ts", "src/lib/forms/env.ts"]);
    // The whole environment goes only to the launch guard (which checks names are set).
    expect(using(/process\.env\s*[^\s.[]/)).toEqual(["src/components/sections/contact-form-section.tsx"]);
    expect(code(path.join(SRC, "components/sections/contact-form-section.tsx"))).toMatch(
      /formEnvProblems\(process\.env\)/,
    );
  });

  it("the launch guard only checks that the variable is set; it never passes its value on", () => {
    const guard = code(path.join(SRC, "lib/forms/launch-guard.ts"));
    expect(guard).not.toMatch(/supabaseSecret|createClient/);
  });

  it("only the lead store uses the key's value", () => {
    expect(using(/\bsupabaseSecret\b/)).toEqual(["src/lib/forms/env.ts", "src/lib/forms/store.ts"]);
  });

  it("the form variables module is imported only by the server-only form modules", () => {
    expect(using(/from\s+["'](?:\.\/env|@\/lib\/forms\/env)["']/)).toEqual([
      "src/lib/forms/email.ts",
      "src/lib/forms/store.ts",
      "src/lib/forms/turnstile.ts",
    ]);
    for (const f of ["env.ts", "email.ts", "store.ts", "turnstile.ts"]) {
      expect(fs.readFileSync(path.join(SRC, "lib/forms", f), "utf8"), f).toMatch(/^import "server-only";/m);
    }
  });

  it("the lead store is used only by the form Server Action", () => {
    expect(using(/from\s+["'](?:\.\/store|@\/lib\/forms\/store)["']/)).toEqual(["src/actions/submit-lead.ts"]);
  });
});

describe("the team's Auth admin module (docs/admin-v2-plan.md D)", () => {
  const MODULE = "src/lib/team/auth-admin.ts";
  const source = () => code(path.join(process.cwd(), MODULE));

  it("is imported by the team action only (by any path: alias, relative, or a dynamic import)", () => {
    expect(using(/["'][^"']*auth-admin["']/)).toEqual(["src/actions/team.ts"]);
    expect(code(path.join(SRC, "actions/team.ts"))).toMatch(/^"use server";/);
  });

  it("is server-only, reads the key itself, and gives out only its three calls: never the client or the key", () => {
    expect(fs.readFileSync(path.join(process.cwd(), MODULE), "utf8")).toMatch(/^import "server-only";/m);
    const exported = [...source().matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class|type)\s+(\w+)/gm)].map(
      (m) => m[1],
    );
    expect(exported.sort()).toEqual(["AuthAdminResult", "banUser", "inviteUser", "unbanUser"]);
    expect(source()).not.toMatch(/^export\s+(?:default|\{)/m);
    // The client is made per call and kept nowhere.
    expect(source()).not.toMatch(/^(?:let|var|const)\s+\w+\s*=\s*createClient/m);
  });

  it("logs nothing itself; the team action's logs carry codes only", () => {
    expect(source()).not.toMatch(/console\./);
    const team = code(path.join(SRC, "actions/team.ts"));
    for (const line of team.match(/console\.\w+\([^;]*\);/g) ?? []) {
      expect(line).not.toMatch(/email|name|reason|key|secret/i);
    }
  });

  it("the lint rule refuses an import of it anywhere else", async () => {
    const { ESLint } = await import("eslint");
    const eslint = new ESLint({ cwd: process.cwd() });
    const text = ['import { banUser } from "@/lib/team/auth-admin";', "export const x = banUser;", ""].join("\n");
    for (const filePath of [
      "src/actions/settings.ts",
      "src/lib/admin/team.ts",
      "src/app/admin/(protected)/team/page.tsx",
    ]) {
      const [result] = await eslint.lintText(text, { filePath });
      expect(
        result.messages.map((m) => m.ruleId),
        filePath,
      ).toContain("no-restricted-imports");
    }
    const [own] = await eslint.lintText(text, { filePath: "src/actions/team.ts" });
    expect(own.messages.map((m) => m.ruleId)).not.toContain("no-restricted-imports");
  }, 60_000);
});
