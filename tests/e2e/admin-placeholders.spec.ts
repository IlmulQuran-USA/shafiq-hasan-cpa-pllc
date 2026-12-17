import AxeBuilder from "@axe-core/playwright";
import { test, type Locator, type Page } from "@playwright/test";
import { adminText as t, adminUse, expect, signIn } from "./admin-helpers";
import { stubTurnstile } from "./helpers";
import { placeholderContrast } from "./placeholder-contrast";

/*
 * The staff admin's example text in empty fields and the show/hide button on every
 * password field (owner, 2026-12-17). Every placeholder comes from content/admin.json.
 * Chromium and WebKit, at 375 and 1440 (the projects).
 */
test.use(adminUse);
test.describe.configure({ timeout: 180_000 });

const o = t.owner;
const tt = t.team;
const local = (prefix: string) => `${prefix}-${test.info().project.name}-${test.info().retry}`;
const toggles = (scope: Page | Locator) => scope.getByRole("button", { name: t.password_toggle, exact: true });
const formOf = (field: Locator) => field.locator("xpath=ancestor::form[1]");
const shot = (name: string) => test.info().outputPath(`${name}-${test.info().project.name}.png`);

async function noAxeViolations(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
    screen,
  ).toEqual([]);
}

/** The field and its button: hidden at first, the button inside the field, 44px, clear of the text. */
async function checkPasswordField(field: Locator, toggle: Locator, autocomplete: string, screen: string) {
  await expect(field, screen).toHaveAttribute("type", "password");
  await expect(field, screen).toHaveAttribute("autocomplete", autocomplete);
  await expect(toggle, screen).toHaveAttribute("type", "button");
  await expect(toggle, screen).toHaveAttribute("aria-pressed", "false");
  await expect(toggle, screen).toHaveAttribute("aria-controls", (await field.getAttribute("id"))!);
  const f = (await field.boundingBox())!;
  const b = (await toggle.boundingBox())!;
  expect(b.width, `${screen}: 44px to tap`).toBeGreaterThanOrEqual(44);
  expect(b.height, `${screen}: 44px to tap`).toBeGreaterThanOrEqual(44);
  expect(b.x, `${screen}: inside the field`).toBeGreaterThanOrEqual(f.x);
  expect(b.x + b.width, `${screen}: inside the field`).toBeLessThanOrEqual(f.x + f.width + 0.5);
  expect(b.y, `${screen}: inside the field`).toBeGreaterThanOrEqual(f.y - 0.5);
  expect(b.y + b.height, `${screen}: inside the field`).toBeLessThanOrEqual(f.y + f.height + 0.5);
  const padding = await field.evaluate((e) => parseFloat(getComputedStyle(e).paddingRight));
  expect(padding, `${screen}: typed text stays clear of the button`).toBeGreaterThanOrEqual(b.width);
}

/** The button shows the password and hides it again; aria-pressed follows; the value and autocomplete stay. */
async function checkToggle(field: Locator, toggle: Locator, autocomplete: string, screen: string) {
  const value = await field.inputValue();
  await toggle.click();
  await expect(field, screen).toHaveAttribute("type", "text");
  await expect(toggle, screen).toHaveAttribute("aria-pressed", "true");
  await expect(field, screen).toHaveValue(value);
  await expect(field, screen).toHaveAttribute("autocomplete", autocomplete);
  await toggle.click();
  await expect(field, screen).toHaveAttribute("type", "password");
  await expect(toggle, screen).toHaveAttribute("aria-pressed", "false");
  await expect(field, screen).toHaveValue(value);
}

test("sign-in and forgot: examples from content; the password field's show/hide button", async ({ page, browserName }) => {
  await stubTurnstile(page);
  await page.goto("/admin/login");
  await expect(page.locator("form[data-ready]")).toHaveCount(1);
  await expect(page.locator("[data-turnstile-stub=rendered]")).toHaveCount(1);

  const email = page.getByRole("textbox", { name: t.sign_in.email });
  const password = page.locator("input[name=password]");
  const toggle = toggles(page);
  await expect(toggle).toHaveCount(1);
  await expect(email).toHaveAttribute("placeholder", t.sign_in.email_placeholder);
  await expect(email).toHaveAttribute("autocomplete", "username");
  await expect(password).toHaveAttribute("placeholder", t.sign_in.password_placeholder);
  await checkPasswordField(password, toggle, "current-password", "sign-in");

  // The placeholder reads at 4.5:1 or more on the admin's field too.
  const contrast = await placeholderContrast(email);
  test.info().annotations.push({ type: "admin placeholder contrast", description: `${contrast.ratio.toFixed(2)}:1 (${contrast.color} on ${contrast.background})` });
  expect(contrast.ratio).toBeGreaterThanOrEqual(4.5);

  await email.fill("staff@example.test");
  await password.fill("Example-Phrase-1!");
  await formOf(password).screenshot({ path: shot("admin-sign-in-hidden") });

  // By keyboard: Tab from the password reaches the button, with a visible focus ring;
  // Space shows the password. (WebKit, like Safari, skips buttons on Tab by default.)
  if (browserName === "chromium") {
    await password.focus();
    await page.keyboard.press("Tab");
    await expect(toggle).toBeFocused();
    // The ring fades in (DESIGN.md §9), so wait for the fade rather than read it mid-way.
    const ring = () =>
      toggle.evaluate((e) => {
        const s = getComputedStyle(e);
        return { style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor };
      });
    await expect.poll(ring).toEqual({ style: "solid", width: "2px", color: "rgb(0, 92, 161)" });
    await page.keyboard.press("Space");
    await expect(password).toHaveAttribute("type", "text");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Space");
    await expect(password).toHaveAttribute("type", "password");
  }
  await checkToggle(password, toggle, "current-password", "sign-in");

  await toggle.click();
  await expect(password).toHaveAttribute("type", "text");
  await page.mouse.move(0, 0);
  await formOf(password).screenshot({ path: shot("admin-sign-in-shown") });
  await noAxeViolations(page, "sign-in, password shown");

  // Sent while shown: the field is hidden again, so a password is never left on screen.
  await email.fill(`${local("nobody")}@example.test`);
  await page.getByRole("button", { name: t.sign_in.button }).click();
  await expect(password).toHaveAttribute("type", "password");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("alert").filter({ hasText: t.sign_in.errors.invalid })).toBeVisible();
  await expect(password).toHaveAttribute("type", "password");

  await page.goto("/admin/login?view=forgot");
  await expect(page.locator("form[data-ready]")).toHaveCount(1);
  await expect(page.getByRole("textbox", { name: t.forgot.email })).toHaveAttribute("placeholder", t.forgot.email_placeholder);
});

test("set password (invitation): both fields have examples and their own show/hide button; axe", async ({ page }) => {
  const name = local("setpw");
  const link = `${adminUse.baseURL}/admin/auth/confirm?token_hash=inv_${name}_${crypto.randomUUID().slice(0, 8)}&type=invite`;
  // Opened from the mail client (another site), as a person does.
  await page.route("https://mail.example.test/**", (route) =>
    route.fulfill({ contentType: "text/html", body: `<!doctype html><a id="go" href="${link}">Open</a>` }),
  );
  await page.goto("https://mail.example.test/inbox");
  await page.locator("#go").click();
  await expect(page.getByRole("heading", { level: 1, name: t.confirm.invite.title })).toBeVisible();
  await page.getByRole("button", { name: t.confirm.button }).click();
  await expect(page).toHaveURL(/\/admin\/set-password$/);
  await expect(page.locator("form[data-ready]")).toHaveCount(1);

  const password = page.locator("input[name=password]");
  const repeat = page.locator("input[name=repeat]");
  await expect(password).toHaveAttribute("placeholder", t.set_password.password_placeholder);
  await expect(repeat).toHaveAttribute("placeholder", t.set_password.repeat_placeholder);
  await expect(toggles(page)).toHaveCount(2);
  await checkPasswordField(password, toggles(page).nth(0), "new-password", "set password");
  await checkPasswordField(repeat, toggles(page).nth(1), "new-password", "set password, repeat");
  await password.fill("Fresh-Phrase-2026!");
  await repeat.fill("Fresh-Phrase-2026!");
  // Each button shows its own field only.
  await toggles(page).nth(1).click();
  await expect(repeat).toHaveAttribute("type", "text");
  await expect(password).toHaveAttribute("type", "password");
  await toggles(page).nth(1).click();
  await checkToggle(password, toggles(page).nth(0), "new-password", "set password");
  await noAxeViolations(page, "set password");
});

test("signed-in screens: every field the brief lists shows its example from content", async ({ page }) => {
  await signIn(page);

  // Leads: the search box, and the export dialog's reason.
  await expect(page.locator("input[name=q]")).toHaveAttribute("placeholder", t.leads.search_placeholder);
  const exportButton = page.getByRole("button", { name: t.export.button });
  await expect(exportButton).toHaveAttribute("data-ready", "");
  await exportButton.click();
  let dialog = page.getByRole("dialog", { name: o.export.title });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel(o.export.reason_label)).toHaveAttribute("placeholder", o.export.reason_placeholder);
  await dialog.getByRole("button", { name: o.cancel }).click();
  await expect(dialog).toBeHidden();

  // One lead: the contact note, the note, and the delete dialog's reason and DELETE box.
  await page.locator(".adm-row-link:visible").first().click();
  await expect(page.locator(".adm-lead:visible")).toBeVisible();
  await expect(page.locator("#adm-contact-note")).toHaveAttribute("placeholder", t.lead.contact_placeholder);
  await expect(page.locator("#adm-note")).toHaveAttribute("placeholder", t.lead.note_placeholder);
  const deleteButton = page.getByRole("button", { name: o.delete.button_one });
  await expect(deleteButton).toHaveAttribute("data-ready", "");
  await deleteButton.click();
  dialog = page.getByRole("dialog", { name: o.delete.title_one });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel(o.delete.reason_label)).toHaveAttribute("placeholder", o.delete.reason_placeholder);
  await expect(dialog.getByLabel(o.delete.confirm_label)).toHaveAttribute("placeholder", o.delete.confirm_placeholder);
  await dialog.getByRole("button", { name: o.cancel }).click();
  await expect(dialog).toBeHidden();

  // Audit log: the two numbers of "Compare a fingerprint".
  await page.goto("/admin/audit");
  const compare = page.locator(".adm-compare");
  await expect(compare.getByLabel(t.audit.compare_entry)).toHaveAttribute("placeholder", t.audit.compare_entry_placeholder);
  await expect(compare.getByLabel(t.audit.compare_note)).toHaveAttribute("placeholder", t.audit.compare_note_placeholder);

  // Team: the invitation's name and email, and the reason for removing someone.
  await page.goto("/admin/team");
  await expect(page.getByRole("heading", { level: 1, name: tt.title })).toBeVisible();
  const invite = page.getByRole("button", { name: tt.invite_button, exact: true });
  await expect(invite).toHaveAttribute("data-ready", "");
  await invite.click();
  dialog = page.getByRole("dialog", { name: tt.invite.title });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel(tt.invite.name_label)).toHaveAttribute("placeholder", tt.invite.name_placeholder);
  await expect(dialog.getByLabel(tt.invite.email_label)).toHaveAttribute("placeholder", tt.invite.email_placeholder);
  await dialog.getByRole("button", { name: o.cancel }).click();
  await expect(dialog).toBeHidden();
  const remove = page.getByRole("button", { name: tt.remove_button, exact: true }).first();
  await expect(remove).toHaveAttribute("data-ready", "");
  await remove.click();
  dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel(tt.remove.reason_label)).toHaveAttribute("placeholder", tt.remove.reason_placeholder);
  await dialog.getByRole("button", { name: o.cancel }).click();
  await expect(dialog).toBeHidden();

  // Settings: the new password twice (each with its button), and a new template's title and text.
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { level: 1, name: t.settings.title })).toBeVisible();
  const password = page.locator("input[name=password]");
  const repeat = page.locator("input[name=repeat]");
  await expect(password).toHaveAttribute("placeholder", t.settings.password.new_placeholder);
  await expect(repeat).toHaveAttribute("placeholder", t.settings.password.repeat_placeholder);
  const pair = toggles(formOf(password));
  await expect(pair).toHaveCount(2);
  await checkPasswordField(password, pair.nth(0), "new-password", "settings");
  await checkPasswordField(repeat, pair.nth(1), "new-password", "settings, repeat");
  await password.fill("Another-Phrase-42!");
  await checkToggle(password, pair.nth(0), "new-password", "settings");
  await checkToggle(repeat, pair.nth(1), "new-password", "settings, repeat");
  const add = page.locator("form").filter({ has: page.getByRole("button", { name: t.settings.templates.add }) });
  await expect(add.getByRole("textbox", { name: t.settings.templates.title_label })).toHaveAttribute(
    "placeholder",
    t.settings.templates.title_placeholder,
  );
  await expect(add.getByRole("textbox", { name: t.settings.templates.body_label })).toHaveAttribute(
    "placeholder",
    t.settings.templates.body_placeholder,
  );
  await noAxeViolations(page, "settings");
});
