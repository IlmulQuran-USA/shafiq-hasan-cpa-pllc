import { test, type Page } from "@playwright/test";
import { adminText as t, adminUse, expect, openMenu, signIn, watchCsp } from "./admin-helpers";

test.use(adminUse);
// One story in three steps: the owner adds a template, a team member uses it, the owner
// removes it. Each step is its own test; they run in order (a retry runs them again,
// with names of its own).
test.describe.configure({ mode: "serial", timeout: 180_000 });

/*
 * Note templates (After v2, docs/admin-v2-plan.md P2), in every browser and width: the
 * owner's list in Settings, the picker on a lead's page, the keyboard, and the log.
 * Supabase is the test stand-in (tests/e2e/stubs/supabase-admin.mjs) over the real
 * migrations; the four browsers and widths share it, so each uses names of its own.
 */

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k]));
const run = () => `${test.info().project.name}-${test.info().retry}`;
const who = (prefix: string) => `${prefix}-tpl-${run()}@example.test`;
const TITLE = () => `Checklist sent ${run()}`;
const BODY = "Sent the document checklist by email.\nAsked for last year's return.";
const CHANGED = "Sent the document checklist by email.\nAsked for last year's return and the W-2.";
/** A lead no other spec works on: Lead16 to Lead19, one for each browser and width (admin-assign-email.spec.ts has Lead21 to Lead24). */
const lead = () =>
  16 + Math.max(0, ["chromium-375", "chromium-1440", "webkit-375", "webkit-1440"].indexOf(test.info().project.name));

const templates = (page: Page) => page.getByRole("region", { name: t.settings.templates.title });

async function signOut(page: Page) {
  await (await openMenu(page)).getByRole("button", { name: t.header.sign_out }).click();
  await expect(page).toHaveURL(/\/admin\/login\?notice=signed-out$/);
}

test("the owner adds a template and changes it; an empty title is refused; the log has no title or text", async ({
  page,
}) => {
  const violations = await watchCsp(page);
  await signIn(page, who("team"));
  await page.goto("/admin/settings");
  const part = templates(page);
  await expect(part.getByText(t.settings.templates.no_client)).toBeVisible();
  const add = part.locator("form").filter({ has: page.getByRole("button", { name: t.settings.templates.add }) });
  await expect(add).toHaveAttribute("data-ready", "");

  // Nothing typed: the title is named, and the focus is on it.
  await add.getByRole("button", { name: t.settings.templates.add }).click();
  const title = add.getByRole("textbox", { name: t.settings.templates.title_label });
  await expect(add.getByText(fill(t.settings.templates.errors.template_title, { max: 60 }))).toBeVisible();
  await expect(title).toBeFocused();

  // By keyboard: the title, Tab to the text, then Enter on the button.
  await title.fill(TITLE());
  await page.keyboard.press("Tab");
  await expect(add.getByRole("textbox", { name: t.settings.templates.body_label })).toBeFocused();
  await page.keyboard.type(BODY);
  await expect(add.getByText(fill(t.settings.templates.count_chars, { n: BODY.length, max: 500 }))).toBeVisible();
  await add.getByRole("button", { name: t.settings.templates.add }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin\/settings\?done=template_added#adm-templates$/);
  await expect(page.getByRole("status")).toHaveText(t.settings.done.template_added);
  const row = templates(page)
    .locator("li")
    .filter({ has: page.getByRole("heading", { name: TITLE() }) });
  await expect(row).toContainText("Asked for last year's return.");

  // Change: open "Change or remove" with the keyboard, change the text, save.
  const edit = row.locator("summary", { hasText: t.settings.templates.edit });
  await edit.focus();
  await page.keyboard.press("Enter");
  const change = row.locator("form").filter({ has: page.getByRole("button", { name: t.settings.templates.save }) });
  await expect(change).toHaveAttribute("data-ready", "");
  await change.getByRole("textbox", { name: t.settings.templates.body_label }).fill(CHANGED);
  await change.getByRole("button", { name: t.settings.templates.save }).click();
  await expect(page).toHaveURL(/\/admin\/settings\?done=template_changed#adm-templates$/);
  await expect(page.getByRole("status")).toHaveText(t.settings.done.template_changed);
  await expect(templates(page).locator("li").filter({ hasText: TITLE() })).toContainText("the W-2");

  // The Audit log names the change, never the title or the text.
  for (const action of ["template_added", "template_changed"] as const) {
    await page.goto(`/admin/audit?action=${action}`);
    const table = page.locator(".adm-table:visible");
    await expect(table.locator("tbody tr:not(.adm-day-row)").first()).toContainText(t.actions[action]);
    await expect(table).not.toContainText(TITLE());
    await expect(table).not.toContainText("checklist");
  }
  expect(violations).toEqual([]);
});

test("a team member starts a note from the template, changes it, and saves an ordinary note", async ({ page }) => {
  const violations = await watchCsp(page);
  await signIn(page, who("mate"));
  // Staff have no templates part in Settings.
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: t.settings.templates.title })).toHaveCount(0);

  await page.goto("/admin/leads");
  await page.getByRole("link", { name: new RegExp(`from Lead${lead()}( |$)`) }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Lead${lead()}`);
  const noteForm = page.locator("form:visible").filter({ has: page.locator("#adm-note") });
  await expect(noteForm).toHaveAttribute("data-ready", "");

  // Choose it, then Use (by keyboard): the box has the text and the focus.
  const pick = noteForm.getByRole("combobox", { name: t.lead.template.label });
  await pick.selectOption({ label: TITLE() });
  await pick.focus();
  await page.keyboard.press("Tab");
  await expect(noteForm.getByRole("button", { name: t.lead.template.use })).toBeFocused();
  await page.keyboard.press("Enter");
  const box = page.locator("#adm-note:visible");
  await expect(box).toHaveValue(CHANGED);
  await expect(box).toBeFocused();

  // The contact note is one line: the same template arrives with a space for the break.
  const contactForm = page.locator("form:visible").filter({ has: page.locator("#adm-contact-note") });
  await contactForm.getByRole("combobox", { name: t.lead.template.label }).selectOption({ label: TITLE() });
  await contactForm.getByRole("button", { name: t.lead.template.use }).click();
  await expect(page.locator("#adm-contact-note:visible")).toHaveValue(CHANGED.replace("\n", " "));
  await expect(page.locator("#adm-contact-note:visible")).toBeFocused();

  // Changed before saving; saved as an ordinary note with its author.
  await box.press("End");
  await box.pressSequentially(` Run ${run()}.`);
  await page.getByRole("button", { name: t.lead.note_save }).click();
  await expect(page.getByRole("status").filter({ hasText: t.lead.done.note })).toBeVisible();
  await expect(page.locator(".adm-history:visible li.adm-tl-note").first()).toContainText(`the W-2. Run ${run()}.`);
  await signOut(page);
  expect(violations).toEqual([]);
});

test("the owner removes the template; the note written with it stays as it was", async ({ page }) => {
  const violations = await watchCsp(page);
  await signIn(page, who("team"));
  await page.goto("/admin/settings");
  const row = templates(page).locator("li").filter({ hasText: TITLE() });
  await row.locator("summary", { hasText: t.settings.templates.edit }).click();
  await expect(row.getByText(t.settings.templates.remove_hint)).toBeVisible();
  const remove = row.locator("form").filter({ has: page.getByRole("button", { name: t.settings.templates.remove }) });
  await expect(remove).toHaveAttribute("data-ready", "");
  await remove.getByRole("button", { name: t.settings.templates.remove }).click();
  await expect(page).toHaveURL(/\/admin\/settings\?done=template_removed#adm-templates$/);
  await expect(page.getByRole("status")).toHaveText(t.settings.done.template_removed);
  await expect(templates(page).locator("li").filter({ hasText: TITLE() })).toHaveCount(0);

  await page.goto("/admin/leads");
  await page.getByRole("link", { name: new RegExp(`from Lead${lead()}( |$)`) }).click();
  await expect(page.locator(".adm-history:visible li.adm-tl-note").filter({ hasText: `Run ${run()}.` })).toContainText(
    "the W-2",
  );
  // The removed template is no longer offered.
  const noteForm = page.locator("form:visible").filter({ has: page.locator("#adm-note") });
  await expect(noteForm.locator("option", { hasText: TITLE() })).toHaveCount(0);
  expect(violations).toEqual([]);
});
