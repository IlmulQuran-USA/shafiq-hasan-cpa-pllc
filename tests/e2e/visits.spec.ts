import { expect, test, type Page, type Request } from "@playwright/test";
import { stubTurnstile } from "./helpers";
import { PUBLIC_ROUTES, site } from "./routes";

/*
 * Admin v2, Stage 6: the visit counter on the public pages (docs/admin-v2-plan.md G2 to
 * G7, J2 point 6). Chromium and WebKit, at 375 and 1440.
 *
 * The firm's setting (content/site.json analytics.visit_counter) is read when the site
 * is built. It is committed "on" since 2026-12-17 and stays on (the owner's decision of
 * 2026-12-19), so the "check" job and the "visits" job of .github/workflows/ci.yml both
 * build it on and run the "on" tests (scripts/visit-counter-on.mjs finds it already on).
 * No job builds it off, so the "off" test below is skipped everywhere
 * (docs/10-OPEN-ITEMS.md). The endpoint's own tests run in both.
 *
 * Every e2e host is 127.0.0.1, not a live host name, so /v never writes anything here:
 * the database side is tested in tests/db/visits.test.ts, the route in
 * tests/unit/visits/route.test.ts.
 */

const ON = site.analytics.visit_counter === "on";

/** Automated browsers send nothing (navigator.webdriver); these tests stand in for a person's browser. */
const asPerson = (page: Page) =>
  page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false, configurable: true }));

/** Every request the page makes to /v. */
function beacons(page: Page) {
  const list: Request[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/v") list.push(r);
  });
  return list;
}
const query = (r: Request) => Object.fromEntries(new URL(r.url()).searchParams);

/** Longer than the beacon's longest wait (idle, at most 3 seconds after the load event). */
const AFTER_THE_LONGEST_WAIT = 4_000;

test.describe("the /v endpoint", () => {
  test("answers every GET with the same empty 204, never cached, no cookie; other methods count nothing and CORS is never answered", async ({
    request,
  }) => {
    for (const q of ["?p=%2F&r=google&e=1", "", "?p=%2Fadmin&r=direct&e=0", "?x=1"]) {
      const res = await request.get(`/v${q}`, { headers: { "x-visit": "1" } });
      expect(res.status(), q).toBe(204);
      expect(res.headers()["cache-control"], q).toBe("no-store");
      expect(res.headers()["set-cookie"], q).toBeUndefined();
      expect((await res.body()).length, q).toBe(0);
    }
    const head = await request.head("/v?p=%2F&r=google&e=1");
    expect(head.status()).toBe(204);
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const res = await request.fetch("/v?p=%2F&r=google&e=1", { method, headers: { "x-visit": "1" } });
      expect(res.status(), method).toBe(405);
      expect(res.headers()["access-control-allow-origin"], method).toBeUndefined();
    }
    const preflight = await request.fetch("/v", {
      method: "OPTIONS",
      headers: {
        origin: "https://evil.example",
        "access-control-request-method": "GET",
        "access-control-request-headers": "x-visit",
      },
    });
    expect(preflight.headers()["access-control-allow-origin"]).toBeUndefined();
    expect(preflight.headers()["access-control-allow-headers"]).toBeUndefined();
  });
});

test.describe("while the counter is off (the firm's default)", () => {
  test.skip(ON, "this build has the counter on");
  test.describe.configure({ timeout: 180_000 });

  test("no public page sends anything to /v, sets a cookie or stores anything, even in a person's browser", async ({
    page,
    context,
  }) => {
    await asPerson(page);
    await stubTurnstile(page);
    const sent = beacons(page);
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route.path);
      await page.waitForLoadState("load");
    }
    await page.waitForTimeout(AFTER_THE_LONGEST_WAIT);
    expect(sent.map((r) => r.url())).toEqual([]);
    expect(await context.cookies()).toEqual([]);
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  });
});

test.describe("while the counter is on", () => {
  test.skip(!ON, 'this build has the counter off (the default); the CI job "visits" builds it on');
  test.describe.configure({ timeout: 180_000 });

  test("one GET to /v per page view, after the load event, same origin, no cookie: only the page, the source and the first-visit mark", async ({
    page,
    context,
  }) => {
    await asPerson(page);
    const sent = beacons(page);
    const first = page.waitForRequest((r) => new URL(r.url()).pathname === "/v");
    await page.goto("/services/tax", { referer: "https://www.google.com/" });
    const req = await first;
    expect(req.method()).toBe("GET");
    expect(query(req)).toEqual({ p: "/services/tax", r: "google", e: "1" });
    expect(new URL(req.url()).origin).toBe(new URL(page.url()).origin);
    const headers = await req.allHeaders();
    expect(headers["x-visit"]).toBe("1");
    expect(headers.cookie).toBeUndefined();
    const res = await req.response();
    expect(res?.status()).toBe(204);
    expect(res?.headers()["cache-control"]).toBe("no-store");
    expect(res?.headers()["set-cookie"]).toBeUndefined();

    // Sent after the page had loaded: it never competes with the page itself.
    const timing = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
      const v = performance.getEntriesByType("resource").find((e) => new URL(e.name).pathname === "/v");
      return { loaded: nav.loadEventEnd, sent: v?.startTime ?? -1 };
    });
    expect(timing.loaded).toBeGreaterThan(0);
    expect(timing.sent).toBeGreaterThanOrEqual(timing.loaded);

    // A page opened inside the site (client navigation): one more, not a new visit.
    const second = page.waitForRequest((r) => new URL(r.url()).pathname === "/v" && query(r).p === "/about");
    const about = page.locator("footer a[href='/about']").first();
    await about.scrollIntoViewIfNeeded();
    await about.click();
    await expect(page).toHaveURL(/\/about$/);
    expect(query(await second)).toEqual({ p: "/about", r: "google", e: "0" });

    // A reload is not a new visit either.
    await page.reload();
    await expect.poll(() => sent.length).toBe(3);
    expect(query(sent[2])).toMatchObject({ p: "/about", e: "0" });

    await page.waitForTimeout(AFTER_THE_LONGEST_WAIT);
    expect(sent).toHaveLength(3);
    expect(await context.cookies()).toEqual([]);
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  });

  test("an automated browser sends nothing", async ({ page }) => {
    const sent = beacons(page);
    await page.goto("/");
    await page.waitForLoadState("load");
    await page.waitForTimeout(AFTER_THE_LONGEST_WAIT);
    expect(sent).toEqual([]);
  });

  test("nothing while the page is hidden; one request once it is shown", async ({ page }) => {
    await asPerson(page);
    await page.addInitScript(() => {
      const w = window as unknown as { shown?: boolean };
      Object.defineProperty(Document.prototype, "visibilityState", {
        get: () => (w.shown ? "visible" : "hidden"),
        configurable: true,
      });
    });
    const sent = beacons(page);
    await page.goto("/contact");
    await page.waitForLoadState("load");
    await page.waitForTimeout(AFTER_THE_LONGEST_WAIT);
    expect(sent).toEqual([]);
    const shown = page.waitForRequest((r) => new URL(r.url()).pathname === "/v");
    await page.evaluate(() => {
      (window as unknown as { shown?: boolean }).shown = true;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(query(await shown)).toMatchObject({ p: "/contact", e: "1" });
  });

  test("the admin's pages never send it", async ({ page }) => {
    await asPerson(page);
    await stubTurnstile(page);
    const sent = beacons(page);
    await page.goto("/admin/login");
    await page.waitForLoadState("load");
    await page.waitForTimeout(AFTER_THE_LONGEST_WAIT);
    expect(sent).toEqual([]);
  });

  test("G5: 30 page views, every one a GET, then a form is still sent", async ({ page }) => {
    // 30 pages, each waiting for its beacon: in Safari (no requestIdleCallback) that is the
    // load plus the 3-second fallback every time, so this test needs more time, not fewer checks.
    test.setTimeout(360_000);
    await asPerson(page);
    await stubTurnstile(page);
    const sent = beacons(page);
    const pages = PUBLIC_ROUTES.filter((r) => r.status === 200).map((r) => r.path);
    for (let i = 0; i < 30; i++) {
      await page.goto(pages[i % pages.length]);
      await expect.poll(() => sent.length, { timeout: 10_000 }).toBeGreaterThanOrEqual(i + 1);
    }
    expect(new Set(sent.map((r) => r.method()))).toEqual(new Set(["GET"]));

    await page.goto("/free-consultation");
    const form = page.locator('[data-section="contact_form"] form');
    await form.scrollIntoViewIfNeeded();
    await form
      .getByRole("textbox", { name: "Name" })
      .fill(`Visits G5 ${test.info().project.name} ${Date.now().toString(36)}`);
    await form.getByRole("textbox", { name: "Phone" }).fill("214-555-0102");
    await form.getByRole("combobox", { name: "Service needed" }).selectOption("IRS Problem");
    await form.getByRole("combobox", { name: "Best time to call" }).selectOption("Morning");
    await page.waitForTimeout(3_200); // people take longer than 3 seconds
    const button = form.getByRole("button", { name: "Request a Call" });
    await button.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await button.click();
    await expect(page).toHaveURL(/\/thank-you$/);
  });
});
