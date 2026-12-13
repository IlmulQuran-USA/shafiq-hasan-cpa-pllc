/**
 * The content gate (`docs/03-CONTENT.md`). Runs before every build (`prebuild`)
 * and in CI.
 *
 *   npm run content:check                          # preview: lists, exit 0
 *   CONTENT_MODE=production npm run content:check  # exit 1 if anything blocks launch
 *
 * It prints three lists (missing information, sections awaiting review, photos
 * not added), writes them to docs/generated/, and refreshes the image manifest
 * the site uses to know which photos exist. There is no force switch, by design.
 *
 * A schema error, an unknown variable, a malformed marker or an unregistered
 * page file fails in both modes.
 *
 * Launch guard for the lead forms (docs/09-LAUNCH-CHECKLIST.md): in production mode
 * it also fails when a form, admin or daily-job environment variable is missing or a
 * Cloudflare Turnstile testing key is in use. The env files are read the way Next.js reads
 * them; only variable names are printed, never values.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { auditContent, exitCodeFor, formatConsole, formatReports } from "../src/lib/content/audit";
import { parseContent } from "../src/lib/content/parse";
import { registry } from "../src/lib/content/registry";
import { ContentError, parseContentMode } from "../src/lib/content/rules";
import { PAGE_KEYS } from "../src/lib/content/schema";
import { adminEnvProblems, formEnvProblems, jobEnvProblems } from "../src/lib/forms/launch-guard";
import { visitEnvProblems } from "../src/lib/visits/launch-guard";

const ROOT = process.cwd();
const PAGES_DIR = path.join(ROOT, "content", "pages");
const IMAGES_DIR = path.join(ROOT, "public", "images");
const REPORT_DIR = path.join(ROOT, "docs", "generated");
const MANIFEST = path.join(ROOT, "src", "lib", "content", "generated", "images.json");

/** Every file under `dir`, as forward-slash paths relative to `dir`. */
function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => path.relative(dir, path.join(d.parentPath, d.name)).split(path.sep).join("/"))
    .sort();
}

/** Writes only when the content changed, so the dev server is not woken for nothing. */
function writeIfChanged(file: string, text: string): void {
  if (existsSync(file) && readFileSync(file, "utf8") === text) return;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function main(): number {
  loadEnvConfig(ROOT, false, { info: () => {}, error: console.error });
  const mode = parseContentMode(process.env.CONTENT_MODE);

  // Every page file must be registered in src/lib/content/registry.ts.
  const known = new Set<string>(PAGE_KEYS);
  const unregistered = listFiles(PAGES_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -".json".length))
    .filter((key) => !known.has(key));
  if (unregistered.length > 0) {
    throw new ContentError(
      `Page files not registered in src/lib/content/registry.ts and schema.ts PAGE_KEYS:\n${unregistered
        .map((k) => `  - content/pages/${k}.json`)
        .join("\n")}`,
    );
  }

  const content = parseContent(registry);

  const images = listFiles(IMAGES_DIR);
  writeIfChanged(MANIFEST, JSON.stringify(images, null, 2) + "\n");
  const present = new Set(images);

  const result = auditContent(content, (file) => present.has(file));

  const reports = formatReports(result.findings);
  writeIfChanged(path.join(REPORT_DIR, "TODO-REPORT.md"), reports.todo);
  writeIfChanged(path.join(REPORT_DIR, "REVIEW-REPORT.md"), reports.review);
  writeIfChanged(path.join(REPORT_DIR, "IMAGE-REPORT.md"), reports.image);

  console.log(`Content gate (CONTENT_MODE=${mode})`);
  console.log(formatConsole(result, mode));
  console.log("Reports written to docs/generated/.");

  const formProblems =
    mode === "production"
      ? [
          ...formEnvProblems(process.env),
          ...adminEnvProblems(process.env),
          ...jobEnvProblems(process.env),
          ...visitEnvProblems(process.env, content.site.analytics.visit_counter),
        ]
      : [];
  if (formProblems.length > 0) {
    console.error(
      `Lead forms, the staff admin, the daily job or the visit counter are not ready for launch:\n${formProblems.map((p) => `  - ${p}`).join("\n")}`,
    );
    return 1;
  }
  return exitCodeFor(mode, result);
}

try {
  process.exitCode = main();
} catch (error) {
  if (error instanceof ContentError) {
    console.error(`Content gate failed:\n${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
