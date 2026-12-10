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
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const NEXT = path.join(process.cwd(), ".next");
const APP = path.join(NEXT, "server", "app");
if (!existsSync(APP)) {
  console.error("No build found: run `npm run build` first.");
  process.exit(2);
}

function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return htmlFiles(p);
    return e.name.endsWith(".html") ? [p] : [];
  });
}

const route = (file) => {
  const r =
    "/" +
    path
      .relative(APP, file)
      .split(path.sep)
      .join("/")
      .replace(/\.html$/, "");
  return r === "/index" ? "/" : r;
};

const gz = (buf) => gzipSync(buf, { level: 9 }).length;
function assets(html, pattern) {
  const urls = new Set([...html.matchAll(pattern)].map((m) => m[1]));
  let bytes = 0;
  for (const u of urls) {
    const file = path.join(NEXT, decodeURIComponent(u.replace(/^\/_next\//, "").split("?")[0]));
    if (existsSync(file)) bytes += gz(readFileSync(file));
  }
  return { files: urls.size, gzip: bytes };
}

const sizes = {};
for (const file of htmlFiles(APP).sort()) {
  const r = route(file);
  if (r.startsWith("/admin") || r === "/_global-error") continue;
  const html = readFileSync(file, "utf8");
  sizes[r] = {
    js: assets(html, /<script[^>]*\ssrc="([^"]+)"/g),
    css: assets(html, /<link[^>]*\shref="([^"]+\.css[^"]*)"/g),
    html: { gzip: gz(Buffer.from(html)) },
  };
}

const kb = (b) => `${(b / 1024).toFixed(2)} KB`;
const out = opt("--out");
if (out) writeFileSync(out, JSON.stringify(sizes, null, 1) + "\n");

const base = opt("--compare") ? JSON.parse(readFileSync(opt("--compare"), "utf8")) : null;
let changed = 0;
console.log("route".padEnd(42) + "JS gzip".padEnd(24) + "CSS gzip".padEnd(24) + "HTML gzip");
for (const r of [...new Set([...Object.keys(sizes), ...Object.keys(base ?? {})])].sort()) {
  const now = sizes[r];
  const was = base?.[r];
  const cell = (k) => {
    if (!now) return "missing".padEnd(24);
    const v = now[k].gzip;
    if (!was) return kb(v).padEnd(24);
    const d = v - was[k].gzip;
    if (d !== 0) changed++;
    return `${kb(v)} ${d === 0 ? "(same)" : `(${d > 0 ? "+" : ""}${d} B)`}`.padEnd(24);
  };
  if (base && (!now || !was)) changed++;
  console.log(r.padEnd(42) + cell("js") + cell("css") + (now ? cell("html").trim() : ""));
}
if (base) {
  console.log(changed ? `${changed} value(s) differ from the base.` : "Every public route is identical to the base.");
  process.exit(changed ? 1 : 0);
}
