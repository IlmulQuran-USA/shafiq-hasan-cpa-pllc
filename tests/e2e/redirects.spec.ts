import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type APIRequestContext } from "@playwright/test";
import nextConfig from "../../next.config";

/*
 * Old-site redirects (docs/02-SITE-STRUCTURE.md "Old-site redirects"): every address
 * of the old ProSites site answers 301 with the closest new page, in any letter case
 * and with a trailing slash, keeping the query string.
 *
 * The expected targets do not come from next.config.ts, the thing under test: they
 * come from the firm's original Apache rules (docs/handoff/old-site-redirects.htaccess),
 * plus the few old addresses those rules missed (EXTRA, below). The old addresses
 * come from the text record of the old site (docs/old-site/).
 *
 * Redirects are answered by the server, the same in every browser: one project runs them.
 */

const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

/** The Apache rules: `RewriteRule ^(about|firmprofile)\.php$ /about/ [R=301,L]`. */
const apache = [...read("docs/handoff/old-site-redirects.htaccess").matchAll(/^RewriteRule \^(.+?)\$ (\S+) \[R=301/gm)].map(
  ([, pattern, target]) => ({ re: new RegExp(`^${pattern}$`), target }),
);

/** Old pages the Apache file has no rule for; next.config.ts sends them home (checked against the old site, 2026-12-07). */
const EXTRA: Record<string, string> = {
  "footerpages.php": "/",
  "securitymeasures.php": "/",
  "lb-subscribe.php": "/",
  "rssfeed.php": "/",
  "calcloader.php": "/",
};

/** Addresses of the old site that were never pages: the old form's POST target. They stay 404. */
const NOT_PAGES = ["feedbackmail.php"];

function expectedTarget(file: string): string | undefined {
  if (EXTRA[file]) return EXTRA[file];
  for (const { re, target } of apache) {
    const m = re.exec(file);
    if (m) return target.replace(/\$(\d)/g, (_, n) => m[Number(n)]).replace(/(.)\/$/, "$1");
  }
  return undefined;
}

/** Every *.php address of the old site's domain named in the old-site record. */
const oldSiteText = ["batch-1-site-wide-facts.md", "batch-2-firm-pages.md", "batch-3-full-text-66-pages.txt", "batch-3-tax-irs-quickbooks.md"]
  .map((f) => read(`docs/old-site/${f}`))
  .join("\n");
const fromOldSite = new Set([...oldSiteText.matchAll(/shafiqhasancpa\.com\/([A-Za-z0-9_.-]+\.php)/gi)].map((m) => m[1].toLowerCase()));

type Redirect = { source: string; destination: string; statusCode?: number; permanent?: boolean };

async function configRedirects(): Promise<Redirect[]> {
  return ((await nextConfig.redirects?.()) ?? []) as Redirect[];
}

/** One hop, without following it. */
async function hop(request: APIRequestContext, url: string) {
  const res = await request.get(url, { maxRedirects: 0 });
  const location = res.headers()["location"];
  return { status: res.status(), location: location ? new URL(location, "http://x").pathname + new URL(location, "http://x").search : null };
}

test.describe("old-site redirects", () => {
  test.beforeEach(() => {
    test.skip(test.info().project.name !== "chromium-1440", "server redirects: one browser is enough");
  });

  let addresses: string[] = [];
  test.beforeAll(async () => {
    const literal = (await configRedirects())
      .map((r) => /^\/([a-z0-9_-]+\.php)$/.exec(r.source)?.[1])
      .filter((f): f is string => !!f);
    addresses = [...new Set([...fromOldSite, ...literal])].sort();
  });

  test("every old page in docs/old-site has a rule, and the Apache file and next.config.ts agree", async () => {
    expect(fromOldSite.size).toBeGreaterThanOrEqual(66);
    const missing = addresses.filter((file) => !expectedTarget(file));
    expect(missing, "old addresses with no expected target").toEqual([]);
    // Every literal rule of next.config.ts is a 301 to the Apache file's target.
    for (const r of await configRedirects()) {
      expect(r.statusCode, r.source).toBe(301);
      const file = /^\/([a-z0-9_-]+\.php)$/.exec(r.source)?.[1];
      if (file) expect(r.destination, file).toBe(expectedTarget(file));
    }
  });

  test("each old address: 301 to the right page, which answers 200", async ({ request }) => {
    const targets = new Set<string>();
    for (const file of addresses) {
      const { status, location } = await hop(request, `/${file}`);
      expect.soft(status, file).toBe(301);
      expect.soft(location, file).toBe(expectedTarget(file));
      targets.add(expectedTarget(file)!);
    }
    for (const target of targets) expect((await request.get(target, { maxRedirects: 0 })).status(), target).toBe(200);
  });

  test("upper-case forms redirect the same way (/About.php, /ABOUT.PHP)", async ({ request }) => {
    for (const file of addresses) {
      const capital = file.replace(/(^|[-_])([a-z])/g, (_, sep: string, c: string) => sep + c.toUpperCase());
      for (const variant of [capital, file.toUpperCase()]) {
        const { status, location } = await hop(request, `/${variant}`);
        expect.soft(status, variant).toBe(301);
        expect.soft(location, variant).toBe(expectedTarget(file));
      }
    }
  });

  test("with a trailing slash: two permanent hops (308 drops the slash, then 301), ending on the right page", async ({ request }) => {
    for (const file of addresses) {
      const first = await hop(request, `/${file}/`);
      expect.soft(first, `${file}/`).toEqual({ status: 308, location: `/${file}` });
      const second = await hop(request, first.location ?? "");
      expect.soft(second, `${file}/ second hop`).toEqual({ status: 301, location: expectedTarget(file) });
    }
  });

  test("the query string is kept (campaign links)", async ({ request }) => {
    expect(await hop(request, "/about.php?utm_source=old")).toEqual({ status: 301, location: "/about?utm_source=old" });
    expect(await hop(request, "/index.php?x=1")).toEqual({ status: 301, location: "/?x=1" });
  });

  test("addresses that were never pages stay 404", async ({ request }) => {
    for (const file of NOT_PAGES) expect((await request.get(`/${file}`, { maxRedirects: 0 })).status(), file).toBe(404);
  });

  test("new addresses: a trailing slash is dropped with a 308; another letter case is a 404, never a second copy", async ({ request }) => {
    expect(await hop(request, "/about/")).toEqual({ status: 308, location: "/about" });
    expect(await hop(request, "/services/tax/")).toEqual({ status: 308, location: "/services/tax" });
    for (const url of ["/About", "/SERVICES", "/services/Tax"]) expect((await request.get(url, { maxRedirects: 0 })).status(), url).toBe(404);
  });
});
