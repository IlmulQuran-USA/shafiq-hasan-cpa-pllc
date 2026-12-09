import { expect, test } from "@playwright/test";
import { adminUse } from "./admin-helpers";
import { stubTurnstile } from "./helpers";

test.use(adminUse);

/*
 * The admin's nonce-based CSP (docs/06-SECURITY.md) in a real browser: every script
 * runs (the page hydrates) and the browser reports no CSP violation.
 */
test("admin pages run under the nonce CSP with no violation", async ({ page }) => {
  const violations: string[] = [];
  await page.exposeFunction("reportViolation", (v: string) => violations.push(v));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) =>
      (window as unknown as { reportViolation: (v: string) => void }).reportViolation(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  await stubTurnstile(page);
  const res = await page.goto("/admin/login");
  const csp = res?.headers()["content-security-policy"] ?? "";
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  expect(nonce).toBeTruthy();
  // Only the admin's own nonce policy: the public static CSP (next.config.ts) leaves out /admin.
  const policies = (await res!.headersArray()).filter((h) => h.name.toLowerCase() === "content-security-policy");
  expect(policies).toHaveLength(1);
  // Next.js sends its own full no-cache header for a per-request page; it must stay private and unstored.
  const cache = res?.headers()["cache-control"] ?? "";
  expect(cache).toContain("private");
  expect(cache).toContain("no-store");
  expect(cache).not.toMatch(/public|s-maxage/);

  // Hydrated: the sign-in form's client code ran (it marks the form), and the Turnstile
  // script a nonce'd script added was allowed by 'strict-dynamic'.
  await expect(page.locator("form[data-ready]")).toHaveCount(1);
  await expect(page.locator("[data-turnstile-stub=rendered]")).toHaveCount(1);

  // Every executable script the server sent carries this response's nonce.
  const missing = await page.evaluate(
    (n) =>
      [...document.querySelectorAll("script")]
        // The Turnstile script is added later by the page's own (nonce'd) code: 'strict-dynamic'
        // trusts it without a nonce, and a block would show up in the violations below.
        .filter((s) => s.type !== "application/ld+json" && !s.src.startsWith("https://challenges.cloudflare.com/"))
        .filter((s) => s.nonce !== n)
        .map((s) => s.src || s.textContent?.slice(0, 40)),
    nonce,
  );
  expect(missing).toEqual([]);
  expect(violations).toEqual([]);
});
