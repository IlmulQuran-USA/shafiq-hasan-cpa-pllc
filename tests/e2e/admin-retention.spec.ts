import { test } from "@playwright/test";
import {
  adminText as t,
  adminUse,
  expect,
  signIn,
  watchCsp,
} from "./admin-helpers";

test.use(adminUse);

/*
 * The retention rule (After v2, docs/admin-v2-plan.md P4), in every browser and width:
 * the owner's part of Settings, a change saved with the code of the sign-in (fresh), the
 * Audit log's row, and the rule turned off again. Supabase is the test stand-in
 * (tests/e2e/stubs/supabase-admin.mjs) over the real migrations. Each browser and width
 * signs in as its own "ret-" owner, whose rule the stand-in keeps apart, so the four
 * never share the firm's one setting, and everyone else (and the daily job in
 * cron.spec.ts) always meets the rule off.
 *
 * Every save is waited for on the "?done=retention" address and the saved message: they
 * appear only after the Server Action has redirected, never before the save is done.
 */

const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k) => String(v[k]));
const run = () => `${test.info().project.name}-${test.info().retry}`;
const who = (prefix: string) => `${prefix}-rtn-${run()}@example.test`;
const r = t.settings.retention;

test("an owner turns the rule on with a fresh code, sees it logged, and turns it off again", async ({
  page,
}) => {
  const violations = await watchCsp(page);
  await signIn(page, who("ret"));
  await page.goto("/admin/settings");
  const part = page.getByRole("region", { name: r.title });
  await expect(
    part.getByText(fill(r.current, { rule: r.rules.off })),
  ).toBeVisible();
  await expect(part.getByText(r.next_off)).toBeVisible();
  await expect(part.getByRole("note")).toContainText(r.note_title);
  await expect(part.locator("form[data-ready]")).toHaveCount(1);
  // The code of the sign-in is fresh: no code field is asked for.
  await expect(part.getByRole("textbox")).toHaveCount(0);
  await expect(part.getByRole("radio", { name: r.rules.off })).toBeChecked();

  await part.getByRole("radio", { name: r.rules["12"] }).check();
  await part.getByRole("button", { name: r.submit }).click();
  await expect(page).toHaveURL(
    /\/admin\/settings\?done=retention#adm-retention$/,
  );
  await expect(page.getByRole("status")).toHaveText(t.settings.done.retention);
  const saved = page.getByRole("region", { name: r.title });
  await expect(
    saved.getByText(fill(r.current, { rule: r.rules["12"] })),
  ).toBeVisible();
  // Changed today: the next run that may delete is tomorrow's, and it says how many.
  await expect(
    saved.getByText(/^Leads the next daily run \(.+\) would delete: \d+$/),
  ).toBeVisible();
  await expect(saved.getByRole("radio", { name: r.rules["12"] })).toBeChecked();

  // The Audit log names the change, from and to, with the owner as the person.
  await page.goto("/admin/audit?action=retention_changed");
  const table = page.locator(".adm-table:visible");
  const row = table
    .locator("tbody tr")
    .filter({
      hasText: fill(t.audit.retention_detail, {
        from: t.audit.retention_off,
        to: r.rules["12"],
      }),
    });
  await expect(row).not.toHaveCount(0);
  await expect(row.first()).toContainText(t.actions.retention_changed);
  await expect(row.first()).toContainText("Retention Owner");

  // And off again.
  await page.goto("/admin/settings");
  const back = page.getByRole("region", { name: r.title });
  await expect(back.locator("form[data-ready]")).toHaveCount(1);
  await back.getByRole("radio", { name: r.rules.off }).check();
  await back.getByRole("button", { name: r.submit }).click();
  await expect(page).toHaveURL(
    /\/admin\/settings\?done=retention#adm-retention$/,
  );
  await expect(page.getByRole("status")).toHaveText(t.settings.done.retention);
  await expect(
    page
      .getByRole("region", { name: r.title })
      .getByText(fill(r.current, { rule: r.rules.off })),
  ).toBeVisible();
  expect(violations).toEqual([]);
});

test("staff do not see the rule at all", async ({ page }) => {
  await signIn(page, who("mate"));
  await page.goto("/admin/settings");
  await expect(
    page.getByRole("heading", { level: 1, name: t.settings.title }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: r.title })).toHaveCount(0);
  await expect(page.getByText(r.legend)).toHaveCount(0);
});
