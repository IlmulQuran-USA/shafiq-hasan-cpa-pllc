import { expect, test } from "@playwright/test";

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
  const res = await page.goto("/admin/login");
  const csp = res?.headers()["content-security-policy"] ?? "";
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  expect(nonce).toBeTruthy();
  expect(res?.headers()["cache-control"]).toBe("private, no-store");

  // Hydrated: a client component reacts to a click.
  const button = page.getByTestId("spike");
  await button.click();
  await expect(button).toHaveText("clicked 1");

  // Every executable script carries this response's nonce.
  const missing = await page.evaluate(
    (n) =>
      [...document.querySelectorAll("script")]
        .filter((s) => s.type !== "application/ld+json" && s.nonce !== n)
        .map((s) => s.src || s.textContent?.slice(0, 40)),
    nonce,
  );
  expect(missing).toEqual([]);
  expect(violations).toEqual([]);
});
