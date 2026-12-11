// The migrations in steps on the CI job's local Supabase stack, the way the owner pushes
// them to the live database: before each migration that has rows here, those rows are
// put in (psql, as postgres), then the migration is applied with `supabase db push`.
// The same steps as openDbInSteps() in tests/db/harness.ts builds on PGlite.
//
//   SB_DB_URL=<the local stack's URL> node tests/db/live-rows/apply.mjs
//
// CI only (the "database" job). It resets the LOCAL stack: every CLI command here runs
// without --linked or --remote, and the job has no access token, password or link.
import { execFileSync, execSync } from "node:child_process";
import { mkdtempSync, readdirSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const url = process.env.SB_DB_URL;
if (!url || !/@(127\.0\.0\.1|localhost):/.test(url)) {
  console.error("apply.mjs: SB_DB_URL must be the local stack's URL (127.0.0.1 or localhost).");
  process.exit(2);
}

const MIGRATIONS = path.join("supabase", "migrations");
const ROWS = path.join("tests", "db", "live-rows");
const migrations = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith(".sql"))
  .sort();
const targets = readdirSync(ROWS)
  .filter((f) => f.endsWith(".sql"))
  .sort();
for (const t of targets) {
  if (!migrations.includes(t)) throw new Error(`live-rows/${t}: no migration of that name`);
}

// The migrations not yet applied wait outside the folder and come back step by step.
const waiting = mkdtempSync(path.join(tmpdir(), "migrations-"));
const later = (from) => migrations.filter((m) => m >= from);
const putBack = (files) => files.forEach((f) => renameSync(path.join(waiting, f), path.join(MIGRATIONS, f)));
const run = (cmd) => {
  console.log(`$ ${cmd}`);
  execSync(cmd, { stdio: "inherit" });
};

const held = targets.length ? later(targets[0]) : [];
for (const f of held) renameSync(path.join(MIGRATIONS, f), path.join(waiting, f));
try {
  run("npx supabase db reset --no-seed");
  for (const [i, target] of targets.entries()) {
    console.log(`rows like the live database before ${target}`);
    execFileSync("psql", [url, "-v", "ON_ERROR_STOP=1", "--single-transaction", "-q", "-f", path.join(ROWS, target)], {
      stdio: "inherit",
    });
    const next = targets[i + 1];
    putBack(held.filter((m) => m >= target && (!next || m < next)));
    run("yes | npx supabase db push");
  }
  run("npx supabase migration list");
} finally {
  // Whatever happened, the folder is whole again.
  for (const f of readdirSync(waiting)) renameSync(path.join(waiting, f), path.join(MIGRATIONS, f));
}
