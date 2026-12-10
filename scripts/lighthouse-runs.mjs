// Prints every Lighthouse run per route, after `lhci autorun`, so an outlier run stays
// visible in the CI log although the assertions use the median of the runs
// (docs/00-PERFORMANCE.md §5).
//
//   node scripts/lighthouse-runs.mjs [dir]     (default .lighthouseci)
//
// Per route: LCP, Performance, FCP and TBT of each run in run order, and the median.
// A run whose largest paint was recorded just after the first paint (1-10 µs, the same
// paint in practice) is marked "*": Lighthouse's simulation then takes its image path and
// counts all the JavaScript, which gave 2.1-3.0 s on text-only pages (CI, 2026-12-10).
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const dir = process.argv[2] ?? ".lighthouseci";
if (!existsSync(dir)) {
  console.log(`No Lighthouse results in ${dir}.`);
  process.exit(0);
}

const rc = JSON.parse(readFileSync("lighthouserc.json", "utf8"));
const lcpLimit = rc.ci.assert.assertMatrix[0].assertions["largest-contentful-paint"][1].maxNumericValue;

const runs = readdirSync(dir)
  .filter((f) => /^lhr-\d+.*\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")))
  .sort((a, b) => Date.parse(a.fetchTime) - Date.parse(b.fetchTime));

const byRoute = new Map();
for (const lhr of runs) {
  const route = new URL(lhr.requestedUrl).pathname;
  const m = lhr.audits.metrics?.details?.items?.[0] ?? {};
  const gap = (m.observedLargestContentfulPaintTs ?? 0) - (m.observedFirstContentfulPaintTs ?? 0);
  if (!byRoute.has(route)) byRoute.set(route, []);
  byRoute.get(route).push({
    lcp: lhr.audits["largest-contentful-paint"].numericValue,
    fcp: lhr.audits["first-contentful-paint"].numericValue,
    tbt: lhr.audits["total-blocking-time"].numericValue,
    perf: lhr.categories.performance?.score ?? null,
    quirk: gap > 0 && gap <= 10,
  });
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const ms = (v) => `${Math.round(v)}`.padStart(5);
const score = (v) => (v === null ? "  -" : `${Math.round(v * 100)}`.padStart(3));

console.log(`Lighthouse, every run (LCP limit ${lcpLimit} ms; the assertions use the median of the runs)`);
console.log(
  "route".padEnd(42) + "LCP ms per run".padEnd(26) + "median   Perf per run   FCP ms per run      TBT ms per run",
);
let marked = false;
for (const [route, rs] of [...byRoute].sort(([a], [b]) => a.localeCompare(b))) {
  const lcps = rs.map((r) => `${ms(r.lcp)}${r.lcp > lcpLimit ? "!" : " "}${r.quirk ? "*" : " "}`).join("");
  marked ||= rs.some((r) => r.quirk);
  console.log(
    route.padEnd(42) +
      lcps.padEnd(26) +
      `${ms(median(rs.map((r) => r.lcp)))}    ` +
      rs
        .map((r) => score(r.perf))
        .join(" ")
        .padEnd(15) +
      rs
        .map((r) => ms(r.fcp))
        .join(" ")
        .padEnd(20) +
      rs.map((r) => ms(r.tbt)).join(" "),
  );
}
console.log(
  `! over the LCP limit in that run.${marked ? " * largest paint recorded 1-10 µs after the first paint (see the header of this script)." : ""}`,
);
