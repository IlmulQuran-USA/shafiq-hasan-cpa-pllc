import { test } from "@playwright/test";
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
/** A lead no other spec gives to anyone: Lead16 to Lead19, one for each browser and width. */
const lead = () =>
  16 + Math.max(0, ["chromium-375", "chromium-1440", "webkit-375", "webkit-1440"].indexOf(test.info().project.name));

type Logged = { kind: string; subject?: string; to?: string[] };
const emailsTo = (address: string): Logged[] =>
  readFileSync(STUB_LOG, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Logged)
    .filter((e) => e.kind === "email" && (e.to ?? []).includes(address));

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
  await page.getByRole("link", { name: new RegExp(`from Lead${lead()}( |$)`) }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Lead${lead()}`);
  const done = page.getByRole("status").filter({ hasText: t.lead.done.assigned });
  const person = page.locator("#adm-person:visible");
  const save = page.getByRole("button", { name: t.lead.save_person });

  await person.selectOption({ label: NAME() });
  await save.click();
  await expect(done).toBeVisible();
  await expect(page.getByText(t.lead.mail_failed)).toHaveCount(0);
  await expect(page.locator("#adm-person:visible option:checked")).toHaveText(NAME());
  await expect.poll(() => emailsTo(ASSIGNEE()).length).toBe(1);
  expect(emailsTo(ASSIGNEE())[0].subject).toBe(t.assign_email.subject_one);

  // Given back to nobody, then to them again: saved, but no second email in 10 minutes.
  await page.locator("#adm-person:visible").selectOption({ label: t.lead.nobody });
  await page.getByRole("button", { name: t.lead.save_person }).click();
  await expect(page).toHaveURL(new RegExp(`done=assigned`));
  await expect(page.locator("#adm-person:visible option:checked")).toHaveText(t.lead.nobody);
  await page.locator("#adm-person:visible").selectOption({ label: NAME() });
  await page.getByRole("button", { name: t.lead.save_person }).click();
  await expect(page.locator("#adm-person:visible option:checked")).toHaveText(NAME());

  // I'll take it: the lead is theirs no more, and nobody is emailed.
  await page.getByRole("button", { name: t.lead.take }).click();
  await expect(page.locator("#adm-person:visible option:checked")).toHaveText("Staff One");
  expect(emailsTo(ASSIGNEE())).toHaveLength(1);
  expect(emailsTo("staff@example.test").filter((e) => e.subject === t.assign_email.subject_one)).toEqual([]);
  expect(violations).toEqual([]);
});
