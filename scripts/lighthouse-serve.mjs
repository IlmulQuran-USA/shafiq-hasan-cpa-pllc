// The server Lighthouse CI starts in CI (scripts/lighthouse-shard.mjs sets it as
// `startServerCommand`): `npm run start`, then one request for each route of the shard
// before Lighthouse is told the server is ready. Only then are the routes measured.
//
//   node scripts/lighthouse-serve.mjs <lighthouserc file>
//
// Why: the first route measured in a job ran on a cold server and a cold machine. The
// server loads a route's code on its first request, and the image optimizer encodes each
// size on its first request; both take the CPU while Chrome measures. The first run of
// that route then showed a long blocking time (TBT 1598 ms and 359 ms, then 36 ms, on
// /about in CI on 2026-12-10). A visitor on the live site meets a warm CDN, not this.
//
// Each route is requested once, with the files its HTML names: scripts, styles, fonts,
// and every image size in its srcset (the formats a browser accepts). Then Chrome loads
// the shard's first route once and closes (scripts/lighthouse-chrome.mjs): the first
// measured run had met a cold browser too. Nothing about the measurement changes: the
// same URLs, runs, settings and assertions (lighthouserc.json).
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { warmChrome } from "./lighthouse-chrome.mjs";

const config = process.argv[2];
if (!config) {
  console.error("usage: node scripts/lighthouse-serve.mjs <lighthouserc file>");
  process.exit(2);
}
const urls = JSON.parse(readFileSync(config, "utf8")).ci.collect.url;

const stdio = ["ignore", "pipe", "inherit"];
const server =
  process.platform === "win32"
    ? spawn("npm run start", { stdio, shell: true })
    : spawn("npm", ["run", "start"], { stdio });
const stop = () => {
  if (server.exitCode === null) server.kill("SIGTERM");
};
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    stop();
    process.exit(0);
  });
}
process.on("exit", stop);
server.on("exit", (code) => {
  console.log(`[warm-up] the server stopped (${code})`);
  process.exit(code ?? 1);
});

// Lighthouse CI starts measuring when it reads "Ready": the server's own line is passed
// on without that word, and the word is printed once the warm-up is done.
let warming = null;
let pending = "";
server.stdout.on("data", (chunk) => {
  pending += chunk.toString();
  const lines = pending.split("\n");
  pending = lines.pop() ?? "";
  for (const line of lines) {
    if (/Ready/.test(line)) {
      console.log(`[server] ${line.replace(/Ready/g, "started")}`);
      warming ??= warmUp().catch((err) => {
        console.error(`[warm-up] failed: ${err?.message ?? err}`);
        process.exit(1);
      });
    } else {
      console.log(`[server] ${line}`);
    }
  }
});

const BROWSER_ACCEPT = {
  page: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  image: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
  other: "*/*",
};

/** The same-site files a page's HTML names: /_next/static/… and every /_next/image size. */
function filesOf(html, base) {
  const found = new Set();
  const text = html.replaceAll("&amp;", "&");
  for (const m of text.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) found.add(m[1]);
  for (const m of text.matchAll(/(?:src|srcSet|srcset|imageSrcSet|imagesrcset)="([^"]+)"/g)) {
    for (const part of m[1].split(",")) {
      const url = part.trim().split(/\s+/)[0];
      if (url.startsWith("/_next/image?")) found.add(url);
    }
  }
  return [...found].map((u) => new URL(u, base).href);
}

async function get(url, kind) {
  const res = await fetch(url, { headers: { accept: BROWSER_ACCEPT[kind] }, redirect: "follow" });
  const body = kind === "page" ? await res.text() : (await res.arrayBuffer(), "");
  return { status: res.status, body };
}

async function warmUp() {
  const started = Date.now();
  const done = new Set();
  for (const url of urls) {
    const page = await get(url, "page");
    let files = 0;
    for (const file of filesOf(page.body, url)) {
      if (done.has(file)) continue;
      done.add(file);
      await get(file, file.includes("/_next/image?") ? "image" : "other");
      files += 1;
    }
    console.log(`[warm-up] ${new URL(url).pathname} ${page.status}, ${files} new files`);
  }
  console.log(`[warm-up] ${urls.length} routes in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  // The browser: one page load of the first route measured, in the Chrome Lighthouse uses.
  await warmChrome(urls[0]);
  console.log("Ready");
}
