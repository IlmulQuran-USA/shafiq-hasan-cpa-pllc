import { expect as baseExpect, type Page } from "@playwright/test";
import text from "../../content/admin.json" with { type: "json" };
import { STUB_STAFF_PHRASE } from "./form-env";
import { stubTurnstile } from "./helpers";

/*
 * Admin e2e helpers. The server's Supabase is the stand-in in
 * tests/e2e/stubs/supabase-admin.mjs (people, codes and links are listed there).
 */
export const adminText = text;

/**
 * Each admin step is a round trip through the server and the stand-in. With four
 * browsers running at once on a small machine a sign-in can take over 10 seconds
 * (measured locally; one request alone takes about 0.1 s), so steps may wait 30 s.
 * Only the waiting is longer: every check is the same.
 */
export const expect = baseExpect.configure({ timeout: 30_000 });

/**
 * The admin specs run over HTTPS (tests/e2e/stubs/tls-proxy.mjs, started by
 * playwright.config.ts): the session cookie is Secure. Each admin spec calls
 * `test.use(adminUse)`.
 */
const tlsPort = Number(process.env.PLAYWRIGHT_TLS_PORT ?? Number(process.env.PLAYWRIGHT_PORT ?? 3100) + 343);
export const adminUse = { baseURL: `https://127.0.0.1:${tlsPort}`, ignoreHTTPSErrors: true };
export const GOOD_CODE = "123456";

/** Email and password on /admin/login (Turnstile answered by the stand-in). */
export async function passwordStep(page: Page, email: string, phrase = STUB_STAFF_PHRASE) {
  await stubTurnstile(page);
  await page.goto("/admin/login");
  await expect(page.locator("form[data-ready]")).toHaveCount(1);
  await page.getByRole("textbox", { name: text.sign_in.email }).fill(email);
  await page.locator("input[name=password]").fill(phrase);
  await expect(page.locator("[data-turnstile-stub=rendered]")).toHaveCount(1);
  await page.getByRole("button", { name: text.sign_in.button }).click();
}

/** Password, then the code: ends on the leads list. */
export async function signIn(page: Page, email = "staff@example.test") {
  await passwordStep(page, email);
  await expect(page.getByRole("heading", { level: 1, name: text.code.title })).toBeVisible();
  await page.getByRole("textbox", { name: text.code.label }).fill(GOOD_CODE);
  await page.getByRole("button", { name: text.code.button }).click();
  // Stage 7: sign-in opens the Dashboard (/admin); the callers go on from the Leads page, as before.
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1, name: text.dashboard.title })).toBeVisible();
  // Let the Dashboard finish before leaving it: its heading comes first and the rest
  // streams in, with script files still loading. Leaving mid-load made WebKit report
  // "Failed to load chunk", and Next.js's error page for it was refused by the admin CSP
  // (as in commit c3c4089). Its last part is Recent leads, or one sentence with no leads.
  await expect(
    page.getByRole("region", { name: text.dashboard.recent.title }).or(page.getByText(text.dashboard.empty)),
  ).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.readyState)).toBe("complete");
  await page.goto("/admin/leads");
  await expect(page.getByRole("heading", { level: 1, name: text.leads.title })).toBeVisible();
}

/**
 * The admin menu (Stage 2): the side menu from 761px; on phones the drawer, which is
 * opened first. Returns the part of the page that holds the menu.
 */
export async function openMenu(page: Page) {
  const button = page.getByRole("button", { name: text.header.menu_open });
  if (await button.isVisible()) {
    const drawer = page.getByRole("dialog", { name: text.header.menu });
    // A tap before React has hydrated the button does nothing (the page is server-rendered
    // first), so tap again until the drawer is open. A wait for the page, not a weaker check.
    await expect(async () => {
      if (!(await drawer.isVisible())) await button.click();
      await expect(drawer).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    return drawer;
  }
  return page.locator(".adm-sidebar");
}

/** Collects CSP violations on every page this tab opens (none are allowed in the admin). */
export async function watchCsp(page: Page) {
  const violations: string[] = [];
  await page.exposeFunction("reportViolation", (v: string) => violations.push(v));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) =>
      (window as unknown as { reportViolation: (v: string) => void }).reportViolation(
        `${e.violatedDirective} ${e.blockedURI} on ${location.pathname}: ${e.sample.slice(0, 80)}`,
      ),
    );
  });
  return violations;
}
