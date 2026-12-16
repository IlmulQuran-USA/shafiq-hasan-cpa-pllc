import { expect, test, type Page } from "@playwright/test";
import site from "../../content/site.json" with { type: "json" };
import { adminUse } from "./admin-helpers";
import { isPhone, open, settled } from "./helpers";

/*
 * "Admin Login" in the top bar (the owner's decision, 2026-12-16): to the right of Client
 * Login, in the same style, desktops only; not in the footer, not in the phone menu. A
 * plain link to /admin in the same tab: a public page fetches nothing of the admin
 * because of it (no request to /admin, no admin script or stylesheet), on load or on hover.
 */

const label = site.ui.admin_login;

/**
 * Every build file a page's HTML names: its scripts and stylesheets, in tags or in the page data.
 * The build puts both under /_next/static/chunks/ (tests/e2e/admin-scope.spec.ts reads them the same way).
 */
const buildFiles = (html: string) =>
  new Set(
    [...html.matchAll(/\/_next\/static\/[\w/.-]+\.(?:js|css)/g)].map(
      (m) => m[0],
    ),
  );

/** Every request the page makes from now on, as path and query, and when the last one started. */
function recordRequests(page: Page) {
  const seen = { urls: [] as string[], last: Date.now() };
  page.on("request", (r) => {
    const url = new URL(r.url());
    seen.urls.push(url.pathname + url.search);
    seen.last = Date.now();
  });
  return seen;
}

/**
 * Proving that nothing is fetched needs a wait: a prefetch starts at once on hover or focus.
 * Wait at least 1.5 s, and until no request has started for 1 s (at most 10 s).
 */
async function quiet(page: Page, seen: { last: number }) {
  const from = Date.now();
  while (
    Date.now() < from + 10_000 &&
    (Date.now() < from + 1_500 || Date.now() - seen.last < 1_000)
  )
    await page.waitForTimeout(100);
}

test("desktops: in the top bar right after Client Login, in the same style, a plain link to /admin", async ({
  page,
}) => {
  test.skip(isPhone(page), "the top bar is for desktops only");
  await open(page, "/");
  const bar = page.locator(".top-bar");
  const link = bar.getByRole("link", { name: label, exact: true });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/admin");
  await expect(link).toHaveAttribute("rel", "nofollow");
  await expect(link).not.toHaveAttribute("target", /./);
  // Right after Client Login: the last two links of the bar, in this order.
  const names = await bar
    .locator("a")
    .evaluateAll((els) => els.map((el) => el.textContent?.trim() ?? ""));
  expect(names.slice(-2)).toEqual([
    expect.stringContaining(site.ui.client_login),
    label,
  ]);
  // The same style as Client Login.
  const client = bar.getByRole("link", {
    name: new RegExp(`^${site.ui.client_login}`),
  });
  expect(await link.getAttribute("class")).toBe(
    await client.getAttribute("class"),
  );
  const style = (el: Element) => {
    const s = getComputedStyle(el);
    return [
      s.color,
      s.fontFamily,
      s.fontSize,
      s.fontWeight,
      s.textDecorationLine,
    ];
  };
  expect(await link.evaluate(style)).toEqual(await client.evaluate(style));
  // The only admin link on the page, and none in the footer.
  await expect(page.locator('a[href^="/admin"]')).toHaveCount(1);
  await expect(page.locator('footer a[href^="/admin"]')).toHaveCount(0);
});

test("phones: no Admin Login, not in the menu and not in the footer", async ({
  page,
}) => {
  test.skip(!isPhone(page), "desktops show it in the top bar");
  await open(page, "/");
  await expect(page.getByRole("link", { name: label })).toHaveCount(0);
  await page
    .locator('button[popovertarget="mobile-menu"]:not([popovertargetaction])')
    .click();
  await settled(page);
  await expect(
    page
      .locator("#mobile-menu")
      .getByRole("link", { name: site.ui.client_login }),
  ).toBeVisible();
  await expect(
    page.locator('#mobile-menu a[href^="/admin"], footer a[href^="/admin"]'),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: label })).toHaveCount(0);
});

test("a public page loads nothing of the admin because of the link: not on load, not on hover or focus", async ({
  page,
  playwright,
}) => {
  test.skip(isPhone(page), "the link is on desktops only");
  // The admin's own build files: those its sign-in page names that the Home page does not.
  const admin = await playwright.request.newContext(adminUse);
  const adminFiles = buildFiles(await (await admin.get("/admin/login")).text());
  await admin.dispose();
  const homeFiles = buildFiles(await (await page.request.get("/")).text());
  const adminOnly = [...adminFiles].filter((f) => !homeFiles.has(f));
  expect(
    adminOnly.some((f) => f.endsWith(".css")),
    "the admin has a stylesheet of its own",
  ).toBe(true);
  expect(
    adminOnly.some((f) => f.endsWith(".js")),
    "the admin has scripts of its own",
  ).toBe(true);

  const requested = recordRequests(page);
  await open(page, "/");
  const link = page
    .locator(".top-bar")
    .getByRole("link", { name: label, exact: true });
  await link.hover();
  await quiet(page, requested);
  await link.focus();
  await quiet(page, requested);

  expect(requested.urls, "the page itself was recorded").toContain("/");
  expect(requested.urls.filter((u) => u.startsWith("/admin"))).toEqual([]);
  expect(
    requested.urls.filter((u) => adminOnly.includes(u.split("?")[0])),
  ).toEqual([]);
});
