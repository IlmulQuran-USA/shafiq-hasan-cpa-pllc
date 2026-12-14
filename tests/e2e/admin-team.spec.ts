import { readFileSync } from "node:fs";
import { test, type Page } from "@playwright/test";
import { adminText as t, adminUse, expect, GOOD_CODE, openMenu, passwordStep, signIn, watchCsp } from "./admin-helpers";
import { STUB_LOG } from "./form-env";

test.use(adminUse);
// Whole journeys of many server round trips each.
test.describe.configure({ timeout: 240_000 });

/*
 * Stage 5 (docs/admin-v2-plan.md B, C8, C10, D, E, I, L2, L3, L11): the Team page, the
 * Settings page, the firm's sign-in rule (E3 cases 1, 4, 6 and 7), the idle sign-out and
 * the reminder. The people are in tests/e2e/stubs/supabase-admin.mjs: team-* owners,
 * mate-* staff, opt-*, optf-*, optown-* and policy-* people with their own firm rule, and
 * noinvite-* / noban-* addresses whose invitation or block fails. Each browser and width
 * uses its own people, so the runs never share one.
 */

type StubEntry = { at: number; kind: string; type?: string; email?: string | null; token_hash?: string };
const stubLog = (): StubEntry[] =>
  readFileSync(STUB_LOG, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as StubEntry);
/** The invitation emails to `email` since `since` (the log file outlives a server, so older runs are in it too). */
const invitesTo = (email: string, since: number) =>
  stubLog().filter((e) => e.at >= since && e.kind === "auth-email" && e.type === "invite" && e.email === email);

/** A name unique to this browser and width, so parallel runs never share a person. */
const who = (prefix: string) => `${prefix}-${test.info().project.name}-${test.info().retry}@example.test`;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

const tt = t.team;
const rowOf = (page: Page, email: string) => page.locator(".adm-team tbody tr").filter({ hasText: email });

/** Opens one of a row's dialogs (or the page's Invite dialog) once React has taken over. */
async function openDialog(page: Page, scope: ReturnType<Page["locator"]> | Page, button: string, title: string) {
  const open = scope.getByRole("button", { name: button, exact: true });
  await expect(open).toHaveAttribute("data-ready", "");
  await open.click();
  const dialog = page.getByRole("dialog", { name: title });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function invite(page: Page, name: string, email: string, role: "staff" | "owner" = "staff") {
  const dialog = await openDialog(page, page, tt.invite_button, tt.invite.title);
  await dialog.getByLabel(tt.invite.name_label).fill(name);
  await dialog.getByLabel(tt.invite.email_label).fill(email);
  await dialog.getByLabel(tt.invite.role_label).selectOption(role);
  await dialog.getByRole("button", { name: tt.invite.submit }).click();
  return dialog;
}

async function done(page: Page, key: keyof typeof tt.done) {
  await expect(page).toHaveURL(new RegExp(`/admin/team\\?done=${key}$`));
  await expect(page.getByRole("status").filter({ hasText: tt.done[key] })).toBeVisible();
}

/** The Audit log's entries for one action that contain `text`. */
async function entries(page: Page, action: string, text: string) {
  await page.goto(`/admin/audit?action=${action}`);
  return page.locator(".adm-table:visible tbody tr").filter({ hasText: text });
}

/* ── The Team page (C8; checklist 6.1 to 6.6) ─────────────────────────────────── */

test("staff see neither the Team page nor its menu item; Settings is there for everyone", async ({ page }) => {
  await signIn(page, "helper@example.test");
  const menu = await openMenu(page);
  await expect(menu.getByRole("link", { name: t.header.settings })).toBeVisible();
  await expect(menu.getByRole("link", { name: t.header.team })).toHaveCount(0);
  await page.goto("/admin/team");
  await expect(page.getByRole("heading", { level: 1, name: t.not_found.title })).toBeVisible();
});

test("invite, send again, withdraw; the same address again is a restore of the same account", async ({ page }) => {
  const violations = await watchCsp(page);
  const since = Date.now();
  await signIn(page, who("team"));
  await expect((await openMenu(page)).getByRole("link", { name: t.header.team })).toBeVisible();
  await page.goto("/admin/team");
  await expect(page.getByRole("heading", { level: 1, name: tt.title })).toBeVisible();
  // My own row: no Remove and no Reset for myself.
  const mine = rowOf(page, who("team"));
  await expect(mine).toContainText(`(${tt.you})`);
  await expect(mine.getByRole("button", { name: tt.remove_button, exact: true })).toHaveCount(0);
  await expect(mine.getByRole("button", { name: tt.reset_button })).toHaveCount(0);

  const email = who("new");
  await invite(page, "New Person", email);
  await done(page, "invited");
  const row = rowOf(page, email);
  await expect(row).toContainText(tt.status.invited);
  await expect(row).toContainText(tt.never);
  expect(invitesTo(email, since)).toHaveLength(1);

  // Already on the team: refused in the dialog, nothing sent.
  const again = await invite(page, "New Person", email);
  await expect(again.getByRole("alert")).toHaveText(tt.errors.already_member);
  await again.getByRole("button", { name: t.owner.cancel }).click();
  expect(invitesTo(email, since)).toHaveLength(1);

  // Send it again: a new email.
  let dialog = await openDialog(page, row, tt.resend_button, fill(tt.resend.title, { name: "New Person" }));
  await expect(dialog).toContainText(email);
  await dialog.getByRole("button", { name: tt.resend.submit }).click();
  await done(page, "resent");
  expect(invitesTo(email, since)).toHaveLength(2);

  // Withdraw it: off the team, sign-in blocked.
  dialog = await openDialog(
    page,
    rowOf(page, email),
    tt.withdraw_button,
    fill(tt.withdraw.title, { name: "New Person" }),
  );
  await dialog.getByRole("button", { name: tt.withdraw.submit }).click();
  await done(page, "withdrawn");
  await expect(rowOf(page, email)).toContainText(tt.status.removed);
  await expect(rowOf(page, email)).not.toContainText(tt.status.not_blocked);

  // The same address again: the same account comes back (one row), and the invitation is sent again.
  await invite(page, "New Person", email);
  await done(page, "restored_invited");
  await expect(rowOf(page, email)).toHaveCount(1);
  await expect(rowOf(page, email)).toContainText(tt.status.invited);
  expect(invitesTo(email, since)).toHaveLength(3);

  // Logged: the invitation with its address, and the withdrawal.
  await expect(await entries(page, "member_invited", email)).not.toHaveCount(0);
  await expect(
    await entries(page, "member_removed", fill(t.audit.withdrawn_detail, { person: "New Person" })),
  ).not.toHaveCount(0);
  expect(violations).toEqual([]);
});

test("a failed invitation or block says what to retry, and the failed block is logged", async ({ page }) => {
  await signIn(page, who("team"));
  await page.goto("/admin/team");

  // The email cannot be sent: nobody is added.
  const lost = who("noinvite");
  const dialog = await invite(page, "Lost Invite", lost);
  await expect(dialog.getByRole("alert")).toHaveText(tt.errors.invite_failed);
  await dialog.getByRole("button", { name: t.owner.cancel }).click();
  await page.reload();
  await expect(rowOf(page, lost)).toHaveCount(0);

  // The block cannot be set: the person is off the team anyway, and the page says so.
  const email = who("noban");
  await invite(page, "Noban Person", email);
  await done(page, "invited");
  let step = await openDialog(
    page,
    rowOf(page, email),
    tt.withdraw_button,
    fill(tt.withdraw.title, { name: "Noban Person" }),
  );
  await step.getByRole("button", { name: tt.withdraw.submit }).click();
  await done(page, "withdrawn_not_blocked");
  const row = rowOf(page, email);
  await expect(row).toContainText(tt.status.removed);
  await expect(row).toContainText(tt.status.not_blocked);

  // "Block sign-in" tries again (with a reason); it still fails here, and says so.
  step = await openDialog(page, row, tt.block, fill(tt.remove.block_title, { name: "Noban Person" }));
  await step.getByLabel(tt.remove.reason_label).fill(`Test of a failed block, ${test.info().project.name}`);
  await step.getByRole("button", { name: tt.remove.block_submit }).click();
  await done(page, "removed_not_blocked");

  // The stand-in answers 500; the log keeps that short code, never a message.
  const failed = fill(t.audit.sign_in_failed_detail, { person: "Noban Person", code: "auth:500" });
  await expect(await entries(page, "sign_in_blocked", failed)).not.toHaveCount(0);
});

test("reset and remove end the open session at once; a removed person cannot sign in; restore brings the same account back", async ({
  browser,
  page,
}) => {
  const mate = who("mate");
  const theirs = await browser.newContext(adminUse);
  const their = await theirs.newPage();
  await signIn(their, mate);

  await signIn(page, who("team"));
  await page.goto("/admin/team");
  const row = rowOf(page, mate);
  await expect(row).toContainText(tt.status.active);
  await expect(row).toContainText(tt.factor_yes);
  await expect(row.locator("time")).toHaveCount(1); // the last sign-in (6.5)

  // Reset the authenticator: their open browser is refused on its next request.
  let dialog = await openDialog(page, row, tt.reset_button, fill(tt.reset.title, { name: "Team Mate" }));
  await dialog.getByRole("button", { name: tt.reset.submit }).click();
  await done(page, "reset");
  await expect(rowOf(page, mate)).toContainText(tt.factor_no);
  await their.goto("/admin/leads");
  await expect(their).toHaveURL(/\/admin\/login/);
  // Their next sign-in: the password, then a new authenticator.
  await passwordStep(their, mate);
  await expect(their.getByRole("heading", { level: 1, name: t.enrol.title })).toBeVisible();
  await their.getByRole("textbox", { name: t.code.label }).fill(GOOD_CODE);
  await their.getByRole("button", { name: t.enrol.button }).click();
  await expect(their).toHaveURL(/\/admin$/);

  // Remove: a reason is required; then access ends at once and the sign-in is blocked.
  await page.reload();
  dialog = await openDialog(page, rowOf(page, mate), tt.remove_button, fill(tt.remove.title, { name: "Team Mate" }));
  await dialog.getByLabel(tt.remove.reason_label).fill("short");
  await dialog.getByRole("button", { name: tt.remove.submit }).click();
  await expect(dialog.getByText(t.owner.errors.reason)).toBeVisible();
  const reason = `Left the firm, test ${test.info().project.name}`;
  await dialog.getByLabel(tt.remove.reason_label).fill(reason);
  await dialog.getByRole("button", { name: tt.remove.submit }).click();
  await done(page, "removed");
  await expect(rowOf(page, mate)).toContainText(tt.status.removed);

  await their.goto("/admin/leads");
  await expect(their).toHaveURL(/\/admin\/login/);
  await passwordStep(their, mate);
  await expect(their.locator(".adm-alert")).toHaveText(t.sign_in.errors.invalid);

  // Logged: the removal with its reason, then the block.
  await expect(await entries(page, "member_removed", reason)).toHaveCount(1);
  await expect(await entries(page, "sign_in_blocked", "Team Mate")).not.toHaveCount(0);

  // Restore: the same account, unblocked; they sign in with their password and code.
  await page.goto("/admin/team");
  dialog = await openDialog(page, rowOf(page, mate), tt.restore_button, fill(tt.restore.title, { name: "Team Mate" }));
  await dialog.getByLabel(tt.invite.role_label).selectOption("staff");
  await dialog.getByRole("button", { name: tt.restore.submit }).click();
  await done(page, "restored");
  await expect(rowOf(page, mate)).toHaveCount(1);
  await expect(rowOf(page, mate)).toContainText(tt.status.active);
  await signIn(their, mate);
  await theirs.close();
});

/* ── The firm's rule (E3 cases 1, 4, 6 and 7) ───────────────────────────────────── */

test("E3 case 1: Required, staff with an authenticator, password only: the code is asked", async ({ page }) => {
  await passwordStep(page, "helper@example.test");
  await expect(page.getByRole("heading", { level: 1, name: t.code.title })).toBeVisible();
  await page.goto("/admin/leads");
  await expect(page.getByRole("heading", { level: 1, name: t.code.title })).toBeVisible();
});

test("E3 case 4: Optional, staff with an authenticator, password only: the code is still asked", async ({ page }) => {
  await passwordStep(page, who("optf"));
  await expect(page.getByRole("heading", { level: 1, name: t.code.title })).toBeVisible();
  await page.goto("/admin/leads");
  await expect(page.getByRole("heading", { level: 1, name: t.code.title })).toBeVisible();
});

test("E3 case 7: Optional, an owner without an authenticator: set-up first", async ({ page }) => {
  await passwordStep(page, who("optown"));
  await expect(page.getByRole("heading", { level: 1, name: t.enrol.title })).toBeVisible();
  await page.goto("/admin/leads");
  await expect(page.getByRole("heading", { level: 1, name: t.enrol.title })).toBeVisible();
});

test("E3 case 6: Optional, staff without an authenticator: let in on the password, with the weekly reminder (L11)", async ({
  page,
}) => {
  const violations = await watchCsp(page);
  await passwordStep(page, who("opt"));
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1, name: t.dashboard.title })).toBeVisible();
  const nudge = page.getByRole("note").filter({ hasText: t.nudge.text });
  await expect(nudge).toBeVisible();
  // Hidden at once; the server's answer (the form's Server Action) brings the week-long cookie.
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/admin");
  await nudge.getByRole("button", { name: t.nudge.later }).click();
  await expect(nudge).toHaveCount(0);
  const answer = await saved;
  expect(answer.ok()).toBe(true);
  // The whole answer, not only its headers: it also carries the refreshed page. A reload
  // while that is still arriving cuts it off; WebKit then reports "Load failed", Next.js
  // shows its built-in error page in the page being left, and the admin's CSP refuses
  // that page's <style> (the trace of PR #22's CI run).
  expect(await answer.finished()).toBeNull();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: t.dashboard.title })).toBeVisible();
  await expect(page.getByRole("note").filter({ hasText: t.nudge.text })).toHaveCount(0);

  // Settings: no authenticator, the password through the reset email, no firm rule.
  await page.goto("/admin/settings");
  await expect(page.getByText(t.settings.authenticator.off)).toBeVisible();
  await expect(page.getByText(t.settings.password.no_factor)).toBeVisible();
  await expect(page.getByRole("link", { name: t.settings.authenticator.turn_on })).toBeVisible();
  await expect(page.getByRole("heading", { name: t.settings.firm.title })).toHaveCount(0);
  expect(violations).toEqual([]);
});

/* ── Settings (C10; checklist 7.1 to 7.5) ─────────────────────────────────────── */

test("staff under Optional: turn the authenticator off (a current code), sign in on the password, set it up again", async ({
  page,
}) => {
  const me = who("optf");
  await signIn(page, me);
  await page.goto("/admin/settings");
  await expect(page.getByText(t.settings.authenticator.on)).toBeVisible();
  const off = page.getByRole("button", { name: t.settings.authenticator.turn_off });
  await expect(page.locator("form[data-ready]").first()).toBeVisible();

  // A wrong code: refused, the authenticator stays.
  const form = page.locator("form").filter({ has: off });
  await form.getByRole("textbox", { name: t.code.label }).fill("000000");
  await off.click();
  await expect(form.getByText(t.owner.errors.code_wrong)).toBeVisible();
  await page.reload();
  await expect(page.getByText(t.settings.authenticator.on)).toBeVisible();

  await page.locator("form").filter({ has: off }).getByRole("textbox", { name: t.code.label }).fill(GOOD_CODE);
  await page.getByRole("button", { name: t.settings.authenticator.turn_off }).click();
  await expect(page).toHaveURL(/\/admin\/settings\?done=mfa_off$/);
  await expect(page.getByRole("status")).toHaveText(t.settings.done.mfa_off);
  await expect(page.getByText(t.settings.authenticator.off)).toBeVisible();

  // Signed out and in again: the password alone is enough now.
  await (await openMenu(page)).getByRole("button", { name: t.header.sign_out }).click();
  await expect(page).toHaveURL(/\/admin\/login\?notice=signed-out$/);
  await passwordStep(page, me);
  await expect(page).toHaveURL(/\/admin$/);

  // The reminder's link: the set-up page, then back to Settings.
  await page.getByRole("note").getByRole("link", { name: t.nudge.action }).click();
  await expect(page.getByRole("heading", { level: 1, name: t.settings.enrol.title })).toBeVisible();
  await page.getByRole("textbox", { name: t.code.label }).fill(GOOD_CODE);
  await page.getByRole("button", { name: t.enrol.button }).click();
  await expect(page).toHaveURL(/\/admin\/settings\?done=mfa_on$/);
  await expect(page.getByText(t.settings.authenticator.on)).toBeVisible();
  await expect(page.getByRole("note").filter({ hasText: t.nudge.text })).toHaveCount(0);
});

test("change the password: a current code and the new one twice; the change is in My activity", async ({ page }) => {
  const me = who("mate-pw");
  await signIn(page, me);
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: t.settings.firm.title })).toHaveCount(0);
  await expect(page.getByText(t.settings.authenticator.required_note)).toBeVisible();
  await expect(page.getByRole("button", { name: t.settings.authenticator.turn_off })).toHaveCount(0);

  const submit = page.getByRole("button", { name: t.settings.password.submit });
  await expect(page.locator("form[data-ready]")).toHaveCount(1);
  await page.getByRole("textbox", { name: t.code.label }).fill(GOOD_CODE);
  await page.locator("input[name=password]").fill("Another-Phrase-42!");
  await page.locator("input[name=repeat]").fill("Another-Phrase-43!");
  await submit.click();
  await expect(page.getByText(t.settings.errors.password_mismatch)).toBeVisible();

  await page.locator("input[name=password]").fill("aaaaaaaaaaaaaa");
  await page.locator("input[name=repeat]").fill("aaaaaaaaaaaaaa");
  await submit.click();
  await expect(page.getByText(t.settings.errors.password_weak)).toBeVisible();

  const phrase = "Another-Phrase-42!";
  await page.locator("input[name=password]").fill(phrase);
  await page.locator("input[name=repeat]").fill(phrase);
  await submit.click();
  await expect(page).toHaveURL(/\/admin\/settings\?done=password$/);
  await expect(page.getByRole("status")).toHaveText(t.settings.done.password);

  await page.goto("/admin/activity");
  await expect(
    page.locator(".adm-table:visible tbody tr").filter({ hasText: t.actions.password_changed }),
  ).not.toHaveCount(0);

  // The new password works.
  // Signed out first (the session ends on the server), then the new password.
  await (await openMenu(page)).getByRole("button", { name: t.header.sign_out }).click();
  await expect(page).toHaveURL(/\/admin\/login\?notice=signed-out$/);
  await passwordStep(page, me, phrase);
  await expect(page.getByRole("heading", { level: 1, name: t.code.title })).toBeVisible();
});

test("the firm's rule: the warning must be ticked; the change is logged; the Team page then warns (L11)", async ({
  page,
}) => {
  const violations = await watchCsp(page);
  await signIn(page, who("policy"));
  // Someone without an authenticator on the team, for the Team page's warning.
  await page.goto("/admin/team");
  await invite(page, "Pending Person", who("pending"));
  await done(page, "invited");
  // Under Required: no warning (L11 is for the Optional rule).
  await expect(page.locator(".adm-done-warning")).toHaveCount(0);

  await page.goto("/admin/settings");
  const firm = page.getByRole("region", { name: t.settings.firm.title });
  await expect(firm.getByText(fill(t.settings.firm.current, { rule: t.settings.firm.rules.required }))).toBeVisible();
  await expect(firm.getByRole("note")).toContainText(t.settings.firm.warning_title);
  // The password form and the rule's form are ready (the note templates' own forms are
  // counted in admin-templates.spec.ts).
  await expect(page.getByRole("region", { name: t.settings.account }).locator("form[data-ready]")).toHaveCount(1);
  await expect(firm.locator("form[data-ready]")).toHaveCount(1);
  await firm.getByRole("radio", { name: new RegExp(t.settings.firm.rules.optional) }).check();
  await firm.getByRole("button", { name: t.settings.firm.submit }).click();
  await expect(firm.getByText(t.settings.errors.acknowledge)).toBeVisible();
  await expect(firm.getByRole("checkbox", { name: t.settings.firm.acknowledge })).toBeFocused();

  await firm.getByRole("checkbox", { name: t.settings.firm.acknowledge }).check();
  await firm.getByRole("button", { name: t.settings.firm.submit }).click();
  await expect(page).toHaveURL(/\/admin\/settings\?done=policy$/);
  await expect(page.getByRole("status")).toHaveText(t.settings.done.policy);
  await expect(page.getByText(fill(t.settings.firm.current, { rule: t.settings.firm.rules.optional }))).toBeVisible();

  await page.goto("/admin/team");
  await expect(page.locator(".adm-done-warning")).toBeVisible();
  const change = fill(t.audit.policy_detail, {
    from: t.settings.firm.rules.required,
    to: t.settings.firm.rules.optional,
  });
  const logged = await entries(page, "mfa_policy_changed", change);
  await expect(logged).not.toHaveCount(0);

  // And back to Required.
  await page.goto("/admin/settings");
  const back = page.getByRole("region", { name: t.settings.firm.title });
  await expect(page.getByRole("region", { name: t.settings.account }).locator("form[data-ready]")).toHaveCount(1);
  await expect(back.locator("form[data-ready]")).toHaveCount(1);
  await back.getByRole("radio", { name: new RegExp(t.settings.firm.rules.required) }).check();
  await back.getByRole("checkbox", { name: t.settings.firm.acknowledge }).check();
  await back.getByRole("button", { name: t.settings.firm.submit }).click();
  await expect(page).toHaveURL(/\/admin\/settings\?done=policy$/);
  await expect(page.getByText(fill(t.settings.firm.current, { rule: t.settings.firm.rules.required }))).toBeVisible();
  expect(violations).toEqual([]);
});

/* ── Idle sign-out (L3: 60 minutes, the warning at 58) ─────────────────────────── */

test("idle: a warning at 58 minutes, Stay keeps the session; at 60 the session ends with a note", async ({ page }) => {
  await page.clock.install();
  await signIn(page, "helper@example.test");
  // The guard has started counting (after the page's JavaScript took over).
  await expect(page.locator("form[data-idle][data-armed]")).toHaveCount(1);
  const warning = page.getByRole("dialog", { name: t.idle.title });
  await expect(warning).toHaveCount(0);

  await page.clock.fastForward("58:01");
  await expect(warning).toBeVisible();
  await warning.getByRole("button", { name: t.idle.stay }).click();
  await expect(warning).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/leads$/);

  await page.clock.fastForward("58:01");
  await expect(warning).toBeVisible();
  await page.clock.fastForward("02:00");
  await expect(page).toHaveURL(/\/admin\/login\?notice=idle$/);
  await expect(page.getByText(t.sign_in.notices.idle)).toBeVisible();
  // The session really ended: the admin asks for a sign-in again.
  await page.goto("/admin/leads");
  await expect(page).toHaveURL(/\/admin\/login/);
});
