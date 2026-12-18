// Switches the visit counter on in this checkout's content/site.json, for the "visits"
// job of .github/workflows/ci.yml only: that job builds the site with the beacon and
// runs the "on" tests (tests/e2e/visits.spec.ts) and Lighthouse on it. Never committed:
// the firm turns the counter on in content/site.json itself, after its Privacy Policy
// is updated (docs/admin-v2-plan.md G6). Refuses to run outside CI.
//
//   CI=true node scripts/visit-counter-on.mjs
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

if (process.env.CI !== "true") {
  console.error("visit-counter-on.mjs runs in CI only (it changes content/site.json in the checkout).");
  process.exit(2);
}
const file = path.join(process.cwd(), "content/site.json");
const before = readFileSync(file, "utf8");
// Admin v3 D: once the firm has switched it on in content/site.json, there is nothing to do.
if (/"visit_counter":\s*"on"/.test(before)) {
  console.log('content/site.json: analytics.visit_counter is already "on" (the firm\'s setting).');
  process.exit(0);
}
const after = before.replace(/("visit_counter":\s*)"off"/, '$1"on"');
if (after === before) {
  console.error('content/site.json: no "visit_counter": "off" to switch on.');
  process.exit(1);
}
writeFileSync(file, after);
console.log('content/site.json: analytics.visit_counter is "on" in this checkout only.');
