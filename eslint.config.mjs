import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const RAW_HTML =
  "Raw HTML is not allowed (docs/06-SECURITY.md): render text with JSX. Only src/components/layout/json-ld.tsx may use dangerouslySetInnerHTML.";

const SECRET_KEY =
  "Only src/actions/team.ts may import the Supabase Auth admin module (docs/admin-v2-plan.md D): it uses the secret key, which equals the owner's account.";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Raw HTML never reaches a page (docs/06-SECURITY.md → "CSP, public pages"): the
  // public CSP has to allow inline scripts, so the content is the line of defence.
  // The one exception is the JSON-LD data block, whose output is escaped and tested.
  {
    files: ["src/**/*.{js,jsx,ts,tsx,mjs}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: RAW_HTML },
        { selector: "Property[key.name='dangerouslySetInnerHTML']", message: RAW_HTML },
        { selector: "AssignmentExpression[left.property.name=/^(innerHTML|outerHTML)$/]", message: RAW_HTML },
        { selector: "CallExpression[callee.property.name=/^(insertAdjacentHTML|createContextualFragment)$/]", message: RAW_HTML },
        { selector: "CallExpression[callee.object.name='document'][callee.property.name=/^(write|writeln)$/]", message: RAW_HTML },
      ],
    },
  },
  {
    files: ["src/components/layout/json-ld.tsx"],
    rules: { "no-restricted-syntax": "off" },
  },
  // The secret key's module has one importer (docs/admin-v2-plan.md D); the guard test
  // tests/unit/security/secret-key-readers.test.ts checks the same and runs this rule.
  {
    files: ["src/**/*.{js,jsx,ts,tsx,mjs}"],
    ignores: ["src/actions/team.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["@/lib/team/auth-admin", "**/team/auth-admin", "./auth-admin", "**/auth-admin"], message: SECRET_KEY }] },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Claude Code skills and project documents are not app code:
    ".claude/**",
    ".agents/**",
    "docs/**",
  ]),
]);

export default eslintConfig;
