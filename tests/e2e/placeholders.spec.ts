import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator } from "@playwright/test";
import site from "../../content/site.json";
import { open, revealed } from "./helpers";
import { placeholderContrast } from "./placeholder-contrast";

/*
 * The example text in the empty fields of the three lead forms (owner, 2026-12-17), in
 * the browser: each field shows its placeholder from content/site.json, the two dropdowns
 * without a chosen default show theirs, the placeholder reads at 4.5:1 or more on the
 * field, and axe finds nothing. Chromium and WebKit, at 375 and 1440 (the projects).
 */

const ph = site.forms.labels.placeholders;

const FORMS = [
  {
    url: "/contact",
    fields: {
      first_name: ph.first_name,
      last_name: ph.last_name,
      company: ph.company,
      email: ph.email,
      phone: ph.phone,
      message: ph.message,
    },
    selects: { industry: ph.industry, heard_about: ph.heard_about },
  },
  { url: "/", fields: { name: ph.name, email: ph.email, phone: ph.phone, message: ph.message }, selects: {} },
  { url: "/free-consultation", fields: { name: ph.name, phone: ph.phone }, selects: {} },
] as const;

const leadForm = (page: import("@playwright/test").Page) => page.locator('[data-section="contact_form"] form');

/** name → placeholder of every visible text field and text area of the form. */
const shown = (form: Locator) =>
  form.locator("input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([name=website]), textarea").evaluateAll((els) =>
    Object.fromEntries(els.map((el) => [el.getAttribute("name"), el.getAttribute("placeholder")])),
  );

for (const f of FORMS) {
  test(`${f.url}: every field shows its example from content; axe passes`, async ({ page }) => {
    await open(page, f.url);
    const form = leadForm(page);
    await revealed(form);
    expect(await shown(form)).toEqual(f.fields);

    for (const [name, text] of Object.entries(f.selects)) {
      const select = form.locator(`select[name="${name}"]`);
      await expect(select.locator("option").first()).toHaveText(text);
      await expect(select.locator("option").first()).toHaveAttribute("value", "");
      await expect(select).toHaveValue("");
    }
    // Radios, the checkbox and the honeypot have no example text.
    await expect(form.locator("input[type=radio][placeholder], input[type=checkbox][placeholder], input[name=website][placeholder]")).toHaveCount(0);

    // The placeholder reads at 4.5:1 or more on the field (WCAG 1.4.3).
    const contrast = await placeholderContrast(form.locator("input[name=email], input[name=phone]").first());
    test.info().annotations.push({ type: "placeholder contrast", description: `${contrast.ratio.toFixed(2)}:1 (${contrast.color} on ${contrast.background})` });
    expect(contrast.ratio).toBeGreaterThanOrEqual(4.5);

    const { violations } = await new AxeBuilder({ page })
      .include('[data-section="contact_form"]')
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);

    // For the pull request: the Contact form, empty, at this project's width.
    if (f.url === "/contact") {
      await form.screenshot({ path: test.info().outputPath(`contact-form-${test.info().project.name}.png`) });
    }
  });
}
