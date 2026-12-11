// Writes the Lighthouse CI config of one CI shard: lighthouserc.json with only that
// shard's share of the URLs (every n-th one), so the routes are measured in parallel
// jobs. Together the shards measure every URL of lighthouserc.json exactly once.
// The server is started by scripts/lighthouse-serve.mjs, which requests each of the
// shard's routes once before Lighthouse starts (the warm-up, CI only). Nothing else
// changes: same runs, same settings, same assertions (tests/unit/lighthouse).
//
//   node scripts/lighthouse-shard.mjs <shard> <total> <output file> [--paths=/,/about]
//
// --paths keeps only those routes (the `photos` job measures three pages with stand-in photos).
import { readFileSync, writeFileSync } from "node:fs";

const [shard, total, out] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
if (!Number.isInteger(shard) || !Number.isInteger(total) || shard < 1 || shard > total || !out) {
  console.error("usage: node scripts/lighthouse-shard.mjs <shard 1..total> <total> <output file>");
  process.exit(2);
}

const rc = JSON.parse(readFileSync("lighthouserc.json", "utf8"));
const only = process.argv
  .find((a) => a.startsWith("--paths="))
  ?.slice("--paths=".length)
  .split(",");
const all = only ? rc.ci.collect.url.filter((u) => only.includes(new URL(u).pathname)) : rc.ci.collect.url;
if (only && all.length !== only.length) {
  console.error(`--paths: not every path is in lighthouserc.json (${only.join(", ")})`);
  process.exit(2);
}
const urls = all.filter((_, i) => i % total === shard - 1);
rc.ci.collect.url = urls;
rc.ci.collect.startServerCommand = `node scripts/lighthouse-serve.mjs ${JSON.stringify(out)}`;
// The warm-up encodes every image size once, so the server says "Ready" later.
rc.ci.collect.startServerReadyTimeout = 300000;
rc.ci.upload.outputDir = `.lighthouseci/reports-${shard}`;
writeFileSync(out, JSON.stringify(rc, null, 2));
console.log(`Lighthouse shard ${shard}/${total}: ${urls.length} URLs`);
for (const url of urls) console.log(`  ${url}`);
