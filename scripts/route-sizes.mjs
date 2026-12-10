// What each public page costs a visitor, from a finished build (`npm run build`):
// the gzip size of its JavaScript, its CSS and its HTML, read from the prerendered
// pages in .next/server/app. Used to prove that admin work changes no public page
// (docs/admin-v2-plan.md, J2).
//
//   node scripts/route-sizes.mjs --out sizes.json             measure and save
//   node scripts/route-sizes.mjs --compare main-sizes.json    measure and compare
//
// With --compare, every route is listed with its change in bytes; the exit code is 1
// when a route's JS, CSS or HTML differs, so a stage that must change nothing public
// can say "identical" with proof. Admin pages are never prerendered, so they are not
// in the list.
//
// What it counts: the <script src> and stylesheet files each page's HTML names (what a
// visit loads before any interaction). The build's random id, which every HTML file
// carries, is replaced by a fixed text first, so two builds of the same code compare
// as identical. A file the HTML names but the build lacks stops the script (exit 2).
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const NEXT = path.join(process.cwd(), ".next");
const APP = path.join(NEXT, "server", "app");
if (!existsSync(APP)) {
  console.error("No build found: run `npm run build` first.");
  process.exit(2);
}
const BUILD_ID = readFileSync(path.join(NEXT, "BUILD_ID"), "utf8").trim();

function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(p);
    return entry.name.endsWith(".html") ? [p] : [];
  });
}

function routeOf(file) {
  const route =
    "/" +
    path
      .relative(APP, file)
      .split(path.sep)
      .join("/")
      .replace(/\.html$/, "");
  return route === "/index" ? "/" : route;
}

const gzipBytes = (buffer) => gzipSync(buffer, { level: 9 }).length;

/** The files named by `pattern` in the page's HTML: how many, and their gzip bytes together. */
function linkedFiles(html, pattern, route) {
  const urls = new Set([...html.matchAll(pattern)].map((m) => m[1]));
  let gzip = 0;
  for (const url of urls) {
    const file = path.join(NEXT, decodeURIComponent(url.replace(/^\/_next\//, "").split("?")[0]));
    if (!existsSync(file)) {
      console.error(`${route}: ${url} is named in the HTML but is not in the build.`);
      process.exit(2);
    }
    gzip += gzipBytes(readFileSync(file));
  }
  return { files: urls.size, gzip };
}

const sizes = {};
for (const file of htmlFiles(APP).sort()) {
  const route = routeOf(file);
  if (route.startsWith("/admin") || route === "/_global-error") continue;
  const html = readFileSync(file, "utf8");
  sizes[route] = {
    js: linkedFiles(html, /<script[^>]*\ssrc="([^"]+)"/g, route),
    css: linkedFiles(html, /<link[^>]*\shref="([^"]+\.css[^"]*)"/g, route),
    html: { gzip: gzipBytes(Buffer.from(html.split(BUILD_ID).join("BUILD_ID"))) },
  };
}

const outFile = option("--out");
if (outFile) writeFileSync(outFile, JSON.stringify(sizes, null, 1) + "\n");

const baseFile = option("--compare");
const base = baseFile ? JSON.parse(readFileSync(baseFile, "utf8")) : null;
const KINDS = ["js", "css", "html"];
const kilobytes = (bytes) => `${(bytes / 1024).toFixed(2)} KB`;

let differences = 0;
console.log("route".padEnd(42) + "JS gzip".padEnd(24) + "CSS gzip".padEnd(24) + "HTML gzip");
for (const route of [...new Set([...Object.keys(sizes), ...Object.keys(base ?? {})])].sort()) {
  const now = sizes[route];
  const was = base?.[route];
  if (!now) {
    differences++;
    console.log(route.padEnd(42) + "missing from this build");
    continue;
  }
  if (base && !was) differences++;
  const deltas = KINDS.map((kind) => (was ? now[kind].gzip - was[kind].gzip : 0));
  differences += deltas.filter((d) => d !== 0).length;
  const cells = KINDS.map((kind, i) => {
    if (!was) return kilobytes(now[kind].gzip);
    const d = deltas[i];
    return `${kilobytes(now[kind].gzip)} ${d === 0 ? "(same)" : `(${d > 0 ? "+" : ""}${d} B)`}`;
  });
  console.log(
    route.padEnd(42) + cells[0].padEnd(24) + cells[1].padEnd(24) + cells[2] + (base && !was ? "  (new)" : ""),
  );
}
if (base) {
  console.log(
    differences ? `${differences} value(s) differ from the base.` : "Every public route is identical to the base.",
  );
  process.exit(differences ? 1 : 0);
}
