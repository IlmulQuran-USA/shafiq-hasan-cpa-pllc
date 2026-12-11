// The browser half of the CI warm-up (scripts/lighthouse-serve.mjs calls it once the server
// is warm, before Lighthouse is told "Ready"). CI only.
//
//   node scripts/lighthouse-chrome.mjs <url>      (by hand: one page load, then exit)
//
// Why: the first Lighthouse run of a CI job met a cold browser, not a cold server. On
// /about in CI run 48678509742 (2026-12-11), the first run's main thread did 3.5 times the
// work of the next two on the same HTML and scripts (style and layout 615 ms against about
// 110 ms; TBT 1134 ms against 46 and 49 ms) while the server answered in 43 ms. Over 60 CI
// runs, every run over the LCP limit that was not the simulation quirk was the first run
// of a job, on whichever route came first (/ and /about).
//
// What it does: starts the Chrome that Lighthouse CI will use (the same path, found the
// same way, with the same --headless=new and launcher defaults), loads one page until it
// has loaded and its fonts are ready, and closes Chrome. Nothing is measured or kept, and
// Lighthouse still starts its own Chrome for every run. The routes, the 3 runs, the
// settings and the assertions are unchanged (lighthouserc.json, tests/unit/lighthouse).
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
// Lighthouse CI's own choice of Chrome: its collect option's default, with no options given.
const { determineChromePath } = require("@lhci/cli/src/utils.js");
// The launcher Lighthouse itself starts Chrome with (Lighthouse's own copy).
const fromLighthouse = createRequire(require.resolve("lighthouse/package.json"));

export async function warmChrome(url) {
  const started = Date.now();
  const { launch } = await import(pathToFileURL(fromLighthouse.resolve("chrome-launcher")).href);
  const puppeteer = (await import("puppeteer-core")).default;
  const chromePath = determineChromePath({});
  const chrome = await launch({ chromePath, chromeFlags: ["--headless=new"] });
  try {
    const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${chrome.port}`, defaultViewport: null });
    const page = await browser.newPage();
    const res = await page.goto(url, { waitUntil: "networkidle0", timeout: 60000 });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.close();
    await browser.disconnect();
    console.log(
      `[warm-up] Chrome: ${new URL(url).pathname} ${res?.status() ?? "?"} in ${((Date.now() - started) / 1000).toFixed(1)} s (${chromePath})`,
    );
  } finally {
    chrome.kill();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const url = process.argv[2];
  if (!url) {
    console.error("usage: node scripts/lighthouse-chrome.mjs <url>");
    process.exit(2);
  }
  await warmChrome(url);
}
