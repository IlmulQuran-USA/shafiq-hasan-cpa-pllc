import { readFileSync } from "node:fs";
import { test, type Page } from "@playwright/test";
import { adminText as t, adminUse, expect, GOOD_CODE, passwordStep, watchCsp } from "./admin-helpers";
import { STUB_LOG } from "./form-env";
import { stubTurnstile } from "./helpers";

/*
 * Sign-in, the second factor, first-time set-up, invitation and reset links, and the
 * attempts that must fail. Supabase is the stand-in (tests/e2e/stubs/supabase-admin.mjs).
 */
test.use(adminUse);
test.describe.configure({ timeout: 180_000 });

type StubEntry = {
  kind: string;
  fn?: string;
  email?: string | null;
  aal?: string | null;
  type?: string;
  token_hash?: string;
};
const stubLog = (): StubEntry[] =>
  readFileSync(STUB_LOG, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as StubEntry);

/** A name unique to this browser and width, so parallel runs never share a person. */
const who = (prefix: string) => `${prefix}-${test.info().project.name}-${test.info().retry}`;

async function codeStep(page: Page, code: string) {
  await page.getByRole("textbox", { name: t.code.label }).fill(code);
  await page.getByRole("button", { name: t.code.button }).click();
}

/**
 * Opens an email link the way a person does: from a page on another site (the mail
 * client), so the browser treats the first request as cross-site (SameSite=Strict).
 */
async function openFromMail(page: Page, link: string) {
  await page.route("https://mail.example.test/**", (route) =>
    route.fulfill({ contentType: "text/html", body: `<!doctype html><a id="go" href="${link}">Open</a>` }),
  );
  await page.goto("https://mail.example.test/inbox");
  await page.locator("#go").click();
}

test("a wrong password and an unknown email get the same message", async ({ page }) => {
  await passwordStep(page, "staff@example.test", "Not-the-right-one-1!");
  const alert = page.getByRole("alert").filter({ hasText: t.sign_in.errors.invalid });
  await expect(alert).toBeVisible();
  const wrongPassword = await alert.textContent();

  await passwordStep(page, "nobody@example.test");
  await expect(page.getByRole("alert").filter({ hasText: t.sign_in.errors.invalid })).toHaveText(wrongPassword!);
  // Still on the password step, no session.
  await expect(page.getByRole("heading", { level: 1, name: t.sign_in.title })).toBeVisible();
});

test("too many attempts are named as such", async ({ page }) => {
  await passwordStep(page, "ratelimited@example.test");
  await expect(page.getByRole("alert").filter({ hasText: t.sign_in.errors.rate_limited })).toBeVisible();
});

test("a wrong code is refused, focus goes to the code field; the right one opens the leads", async ({ page }) => {
  await passwordStep(page, "staff@example.test");
  await codeStep(page, "000000");
  const field = page.getByRole("textbox", { name: t.code.label });
  await expect(page.getByText(t.code.errors.wrong)).toBeVisible();
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await codeStep(page, "12345");
  await expect(page.getByText(t.code.errors.format)).toBeVisible();
  await codeStep(page, GOOD_CODE);
  await expect(page).toHaveURL(/\/admin\/leads$/);
});

test("password only: the stand-in would hand out leads, the app still shows none", async ({ page }) => {
  const before = stubLog().length;
  // leaky@: the database stand-in "forgets" its rules and answers any admin_* call.
  await passwordStep(page, "leaky@example.test");
  await expect(page.getByRole("heading", { level: 1, name: t.code.title })).toBeVisible();
  for (const url of ["/admin", "/admin/audit", `/admin/leads/${crypto.randomUUID()}`]) {
    await page.goto(url);
    await expect(page, url).toHaveURL(/\/admin\/login$/);
    await expect(page.getByRole("heading", { level: 1, name: t.code.title })).toBeVisible();
  }
  const exported = await page.request.post("/admin/leads/export", { multipart: {}, maxRedirects: 0 });
  expect(exported.status()).toBe(303);
  await expect(page.locator("body")).not.toContainText("Lead1");
  // The app never even asked: no admin function was called for this session.
  const calls = stubLog()
    .slice(before)
    .filter((e) => e.kind === "supabase-rpc" && e.email === "leaky@example.test" && e.fn !== "is_staff_mfa");
  expect(calls).toEqual([]);
});

test("a sign-in older than 8 hours: signed out with a plain notice, no admin function called", async ({ page }) => {
  const email = `${who("old")}@example.test`;
  await passwordStep(page, email);
  await codeStep(page, GOOD_CODE);
  await expect(page).toHaveURL(/\/admin\/login\?notice=timed-out$/);
  await expect(page.getByRole("status")).toHaveText(t.sign_in.notices["timed-out"]);
  await expect(page.locator("body")).not.toContainText("Lead1");
  // Signed out for real: the next visit is the plain sign-in page.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByRole("heading", { level: 1, name: t.sign_in.title })).toBeVisible();
  const calls = stubLog().filter((e) => e.kind === "supabase-rpc" && e.email === email && e.fn?.startsWith("admin_"));
  expect(calls).toEqual([]);
});

test("not in staff: signed out right after the code, with a plain notice", async ({ page }) => {
  await passwordStep(page, "outsider@example.test");
  await codeStep(page, GOOD_CODE);
  await expect(page).toHaveURL(/\/admin\/login\?notice=no-access$/);
  await expect(page.getByRole("status")).toHaveText(t.sign_in.notices["no-access"]);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByRole("heading", { level: 1, name: t.sign_in.title })).toBeVisible();
});

test("the database is down: an error state, no lead data", async ({ page }) => {
  await passwordStep(page, "down@example.test");
  await codeStep(page, GOOD_CODE);
  await expect(page.getByRole("heading", { level: 1, name: t.unavailable.title })).toBeVisible();
  await expect(page.locator(".adm-table")).toHaveCount(0);
});

test("first-time set-up: QR code and key, then the code, then the leads", async ({ page }) => {
  const violations = await watchCsp(page);
  await passwordStep(page, `${who("enrol")}@example.test`);
  await expect(page.getByRole("heading", { level: 1, name: t.enrol.title })).toBeVisible();
  const qr = page.getByRole("img", { name: t.enrol.qr_alt });
  await expect(qr).toBeVisible();
  // The picture really decodes (a broken image would still be "visible").
  await expect.poll(() => qr.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(page.getByTestId("totp-secret")).toHaveText(/^[A-Z2-7]{4}( [A-Z2-7]{1,4})+$/);
  await page.getByRole("textbox", { name: t.code.label }).fill(GOOD_CODE);
  await page.getByRole("button", { name: t.enrol.button }).click();
  await expect(page).toHaveURL(/\/admin\/leads$/);
  await expect(page.getByRole("heading", { level: 1, name: t.leads.title })).toBeVisible();
  expect(violations).toEqual([]);
});

test("invitation from the mail client (another site): a scanner's GETs use nothing; then password, authenticator, leads", async ({
  page,
  request,
}) => {
  const name = who("invited");
  const link = `/admin/auth/confirm?token_hash=inv_${name}_${crypto.randomUUID().slice(0, 8)}&type=invite`;
  const base = adminUse.baseURL;

  // A mail scanner opens the link first, twice. Nothing is used up.
  for (let i = 0; i < 2; i++) {
    const res = await request.get(link);
    expect(res.status()).toBe(200);
  }

  await openFromMail(page, `${base}${link}`);
  await expect(page.getByRole("heading", { level: 1, name: t.confirm.invite.title })).toBeVisible();
  await page.getByRole("button", { name: t.confirm.button }).click();

  await expect(page).toHaveURL(/\/admin\/set-password$/);
  await page.locator("input[name=password]").fill("Fresh-Phrase-2026!");
  await page.locator("input[name=repeat]").fill("Fresh-Phrase-2026!");
  await page.getByRole("button", { name: t.set_password.button }).click();

  await expect(page).toHaveURL(/\/admin\/login\?notice=password-set$/);
  await expect(page.getByRole("heading", { level: 1, name: t.enrol.title })).toBeVisible();
  await page.getByRole("textbox", { name: t.code.label }).fill(GOOD_CODE);
  await page.getByRole("button", { name: t.enrol.button }).click();
  await expect(page).toHaveURL(/\/admin\/leads$/);
  await expect(page.getByRole("heading", { level: 1, name: t.leads.title })).toBeVisible();

  // The link worked once.
  await page.context().clearCookies();
  await page.goto(link);
  await page.getByRole("button", { name: t.confirm.button }).click();
  await expect(page.getByRole("alert").filter({ hasText: t.confirm.errors.expired_invite })).toBeVisible();
});

test("password reset from the mail client: link, code first (an authenticator is set up), new password, leads", async ({
  page,
}) => {
  const email = `${who("reset")}@example.test`;
  await stubTurnstile(page);
  await page.goto("/admin/login?view=forgot");
  await expect(page.locator("form[data-ready]")).toHaveCount(1);
  await page.getByRole("textbox", { name: t.forgot.email }).fill(email);
  await expect(page.locator("[data-turnstile-stub=rendered]")).toHaveCount(1);
  await page.getByRole("button", { name: t.forgot.button }).click();
  await expect(page.getByRole("status")).toHaveText(t.forgot.sent);

  const mail = [...stubLog()]
    .reverse()
    .find((e) => e.kind === "auth-email" && e.type === "recovery" && e.email === email);
  expect(mail?.token_hash).toBeTruthy();
  await page.context().clearCookies();
  await openFromMail(page, `${adminUse.baseURL}/admin/auth/confirm?token_hash=${mail!.token_hash}&type=recovery`);
  await expect(page.getByRole("heading", { level: 1, name: t.confirm.recovery.title })).toBeVisible();
  await page.getByRole("button", { name: t.confirm.button }).click();

  // An authenticator is set up: the code comes before the new password.
  await expect(page.getByRole("heading", { level: 1, name: t.code.title })).toBeVisible();
  await codeStep(page, GOOD_CODE);
  await expect(page).toHaveURL(/\/admin\/set-password$/);
  await page.locator("input[name=password]").fill("Short1!");
  await page.locator("input[name=repeat]").fill("Short1!");
  await page.getByRole("button", { name: t.set_password.button }).click();
  await expect(page.getByText(t.set_password.errors.short)).toBeVisible();
  await page.locator("input[name=password]").fill("New-Reset-Phrase-9!");
  await page.locator("input[name=repeat]").fill("New-Reset-Phrase-9!");
  await page.getByRole("button", { name: t.set_password.button }).click();
  await expect(page).toHaveURL(/\/admin\/leads$/);
});

test("an unknown address asking for a reset gets the same answer", async ({ page }) => {
  await stubTurnstile(page);
  await page.goto("/admin/login?view=forgot");
  await expect(page.locator("form[data-ready]")).toHaveCount(1);
  await page.getByRole("textbox", { name: t.forgot.email }).fill("nobody@example.test");
  await expect(page.locator("[data-turnstile-stub=rendered]")).toHaveCount(1);
  await page.getByRole("button", { name: t.forgot.button }).click();
  await expect(page.getByRole("status")).toHaveText(t.forgot.sent);
});
