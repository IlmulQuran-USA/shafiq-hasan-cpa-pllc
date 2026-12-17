// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import realSite from "../../../content/site.json";
import type { Section } from "@/lib/content/schema";
import { prepareGlobal, preparePage } from "@/lib/content/rules";
import { makeCtx, makePage, makeSite } from "../content/fixtures";

/*
 * The example text in the empty fields of the three lead forms (owner, 2026-12-17):
 * every text field shows its placeholder from content/site.json (forms.labels.placeholders),
 * the two dropdowns without a chosen default show theirs as the empty first option, and
 * nothing else (radios, the checkbox, hidden inputs, the best-time dropdown) gets one.
 */

vi.mock("server-only", () => ({}));
vi.mock("@/actions/submit-lead", () => ({ submitLead: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, prefetch, ...props }: ComponentProps<"a"> & { href: string; prefetch?: boolean }) => (
    <a href={href} data-prefetch={prefetch === false ? "off" : "on"} {...props} />
  ),
}));
vi.mock("next/image", () => ({
  default: ({ alt, src, width, height }: ComponentProps<"img">) => (
    // eslint-disable-next-line @next/next/no-img-element -- a stand-in for next/image in tests
    <img alt={alt} src={String(src)} width={width} height={height} />
  ),
}));

const { SectionRenderer } = await import("@/components/sections/section-renderer");
const { ContactFormSection } = await import("@/components/sections/contact-form-section");

afterEach(cleanup);

const ph = realSite.forms.labels.placeholders;

function renderForm(variant: "full" | "short" | "callback") {
  const site = makeSite();
  const ctx = makeCtx("preview", site, []);
  const section: Section = { type: "contact_form", variant, heading: "Tell us what you need", text: "Send a message." };
  const page = preparePage("index", makePage([section]), ctx);
  const global = prepareGlobal(site, ctx).value;
  return render(
    <SectionRenderer extras={{ contactForm: ContactFormSection }} sections={page.sections} site={global} mode="preview" />,
  );
}

/** name → placeholder of every field that has one; fields without one are listed as null. */
const placeholders = (container: HTMLElement) =>
  Object.fromEntries(
    [...container.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("form input, form textarea")]
      .filter((el) => el.name !== "website" && el.type !== "hidden")
      .map((el) => [`${el.name}${el.type === "radio" ? `:${el.value}` : ""}`, el.getAttribute("placeholder")]),
  );

const firstOption = (container: HTMLElement, name: string) => {
  const select = container.querySelector<HTMLSelectElement>(`select[name="${name}"]`)!;
  return { value: select.options[0].value, text: select.options[0].text, selected: select.value };
};

describe("lead form placeholders (content/site.json forms.labels.placeholders)", () => {
  it("the content holds a plain example for every field the brief lists", () => {
    expect(ph).toEqual({
      _help: expect.any(String),
      name: "John Smith",
      first_name: "John",
      last_name: "Smith",
      company: "Smith Consulting LLC",
      email: "john@example.com",
      phone: "(214) 555-0123",
      message: "Briefly tell us how we can help. Please do not include Social Security numbers.",
      industry: "Select an industry",
      heard_about: "Select one",
    });
  });

  it("the form gets the placeholders without the editor's note (_help stays out of the page)", () => {
    const site = makeSite();
    const global = prepareGlobal(site, makeCtx("preview", site, [])).value;
    expect(global.form.placeholders).not.toHaveProperty("_help");
    expect(global.form.placeholders.name).toBe(ph.name);
  });

  it("full (Contact): every text field shows its example; radios and the checkbox show none", () => {
    const { container } = renderForm("full");
    expect(placeholders(container)).toEqual({
      first_name: ph.first_name,
      last_name: ph.last_name,
      company: ph.company,
      email: ph.email,
      phone: ph.phone,
      "preferred_contact:Phone": null,
      "preferred_contact:Email": null,
      "preferred_contact:Zoom": null,
      message: ph.message,
      reminders: null,
    });
    // The two dropdowns with no chosen default: their empty first option shows its text.
    expect(firstOption(container, "industry")).toEqual({ value: "", text: ph.industry, selected: "" });
    expect(firstOption(container, "heard_about")).toEqual({ value: "", text: ph.heard_about, selected: "" });
    // Service keeps its own empty first option.
    expect(firstOption(container, "service")).toEqual({
      value: "",
      text: realSite.forms.labels.service_placeholder,
      selected: "",
    });
  });

  it("short (Home): name, email, phone and message show their examples", () => {
    const { container } = renderForm("short");
    expect(placeholders(container)).toEqual({
      name: ph.name,
      email: ph.email,
      phone: ph.phone,
      "preferred_contact:Phone": null,
      "preferred_contact:Email": null,
      "preferred_contact:Zoom": null,
      message: ph.message,
    });
  });

  it("callback (Free Consultation): name and phone show their examples; best time keeps its chosen default", () => {
    const { container } = renderForm("callback");
    expect(placeholders(container)).toEqual({ name: ph.name, phone: ph.phone });
    const best = firstOption(container, "best_time");
    expect(best.value).not.toBe("");
    expect(best.selected).toBe(realSite.forms.labels.best_time_options[0]);
  });

  it("the hidden form name and the honeypot get no placeholder", () => {
    const { container } = renderForm("full");
    for (const el of container.querySelectorAll('input[type="hidden"], input[name="website"]')) {
      expect(el.hasAttribute("placeholder")).toBe(false);
    }
  });
});
