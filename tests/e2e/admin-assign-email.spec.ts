import { test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { adminText as t, adminUse, expect, openMenu, signIn, watchCsp } from "./admin-helpers";
import { STUB_LOG } from "./form-env";

test.use(adminUse);
// Two steps in order: the person to give leads to signs in once (so they are a current
// member), then a team member gives them a lead. A retry runs both again with new names.
test.describe.configure({ mode: "serial", timeout: 180_000 });

/*
 * The assignment email (After v2, docs/admin-v2-plan.md P3), in every browser and width.
 * Supabase and Resend are the test stand-ins (tests/e2e/stubs/supabase-admin.mjs,
 * tests/e2e/stubs/outside-services.mjs): no email leaves the machine; the stand-in
 * writes each one it is given to its log, which this spec reads.
 */

const run = () => `${test.info().project.name}-${test.info().retry}`;
const ASSIGNEE = () => `asg-${run()}@example.test`;
const NAME = () => `Assignee ${run()}`;
/**
 * A lead no other spec works on: Lead21 to Lead24 (the stand-in's seed), one for each
 * browser and width. No other spec opens, changes or counts them by name, and the list's
 * first page (Lead1 to Lead20) and the oldest (Lead30) do not depend on who has them.
 */
const lead = () =>
  21 + Math.max(0, ["chromium-375", "chromium-1440", "webkit-375", "webkit-1440"].indexOf(test.info().project.name));
const leadId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

type Logged = { kind: string; subject?: string; to?: string[] };
const emailsTo = (address: string): Logged[] =>
  readFileSync(STUB_LOG, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Logged)
    .filter((e) => e.kind === "email" && (e.to ?? []).includes(address));

/**
 * Clicks a button of the Person box and waits for that save to finish: the whole answer
 * of its POST (the Server Action, with the page it redirects to), then "Save person"
 * usable again (every button of the box is off while one of them is saving; a click
 * while it is off is lost). Then the newest "Assigned a lead" line of the timeline must
 * read `change`: a line only this save writes, so it cannot be there before.
 */
async function savePerson(page: Page, button: Locator, change: string) {
  const path = new URL(page.url()).pathname;
  const answered = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === path);
  await button.click();
  const answer = await answered;
  expect(answer.ok()).toBe(true);
  expect(await answer.finished()).toBeNull();
  await expect(page.getByRole("button", { name: t.lead.save_person })).toBeEnabled();
  const newest = page.locator(".adm-history:visible li").filter({ hasText: t.actions.assigned }).first();
  await expect(newest).toContainText(change);
}

test("the person to give leads to signs in once", async ({ page }) => {
  await signIn(page, ASSIGNEE());
  await (await openMenu(page)).getByRole("button", { name: t.header.sign_out }).click();
  await expect(page).toHaveURL(/\/admin\/login\?notice=signed-out$/);
});

test("a lead given to another person: one email to their sign-in address; none again within 10 minutes, none for I'll take it", async ({
  page,
}) => {
  const violations = await watchCsp(page);
  expect(emailsTo(ASSIGNEE())).toEqual([]);
  await signIn(page);
  await page.goto(`/admin/leads/${leadId(lead())}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Lead${lead()}`);
  const box = page.locator("form:visible").filter({ has: page.locator("#adm-person") });
  await expect(box).toHaveAttribute("data-ready", "");
  const person = page.locator("#adm-person:visible");
  const save = page.getByRole("button", { name: t.lead.save_person });
  const { no_one: noOne } = t.audit;

  // To them: saved, one email to their sign-in address.
  await person.selectOption({ label: NAME() });
  await savePerson(page, save, ` to ${NAME()})`);
  await expect(page.getByRole("status").filter({ hasText: t.lead.done.assigned })).toBeVisible();
  await expect(page.getByText(t.lead.mail_failed)).toHaveCount(0);
  await expect(page.locator("#adm-person:visible option:checked")).toHaveText(NAME());
  expect(emailsTo(ASSIGNEE()).map((e) => e.subject)).toEqual([t.assign_email.subject_one]);

  // Back to nobody, then to them again: both saved, but no second email in 10 minutes.
  await person.selectOption({ label: t.lead.nobody });
  await savePerson(page, save, `(${NAME()} to ${noOne})`);
  await expect(page.locator("#adm-person:visible option:checked")).toHaveText(t.lead.nobody);
  await person.selectOption({ label: NAME() });
  await savePerson(page, save, `(${noOne} to ${NAME()})`);
  await expect(page.locator("#adm-person:visible option:checked")).toHaveText(NAME());
  await expect(page.getByText(t.lead.mail_failed)).toHaveCount(0);
  expect(emailsTo(ASSIGNEE())).toHaveLength(1);

  // I'll take it: the lead is theirs no more, and nobody is emailed.
  await savePerson(page, page.getByRole("button", { name: t.lead.take }), `(${NAME()} to Staff One)`);
  await expect(page.locator("#adm-person:visible option:checked")).toHaveText("Staff One");
  expect(emailsTo(ASSIGNEE())).toHaveLength(1);
  expect(emailsTo("staff@example.test").filter((e) => e.subject === t.assign_email.subject_one)).toEqual([]);
  expect(violations).toEqual([]);
});
