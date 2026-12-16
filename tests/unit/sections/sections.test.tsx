// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import realHome from "../../../content/pages/index.json";
import realSiteJson from "../../../content/site.json";
import { ICON_KEYS, PageSchema, SiteSchema, type Section } from "@/lib/content/schema";
import { ContentError, prepareGlobal, preparePage, type ContentMode } from "@/lib/content/rules";
import { TODO, makeCtx, makePage, makeSite } from "../content/fixtures";

vi.mock("server-only", () => ({}));
// The form's Server Action is never called here (tests/unit/forms covers it).
vi.mock("@/actions/submit-lead", () => ({ submitLead: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, prefetch, ...props }: ComponentProps<"a"> & { href: string; prefetch?: boolean }) => (
    <a href={href} data-prefetch={prefetch === false ? "off" : "on"} {...props} />
  ),
}));
vi.mock("next/image", () => ({
  default: ({ alt, src, width, height, sizes, preload }: ComponentProps<"img"> & { preload?: boolean }) => (
    // eslint-disable-next-line @next/next/no-img-element -- a stand-in for next/image in tests
    <img alt={alt} src={String(src)} width={width} height={height} sizes={sizes} data-preload={preload ? "yes" : "no"} />
  ),
}));

const { SectionRenderer, sectionTones } = await import("@/components/sections/section-renderer");
const { ContactFormSection } = await import("@/components/sections/contact-form-section");
/** The pages with a form pass it in (PageExtras.contactForm). */
const withForm = { contactForm: ContactFormSection };
const { SectionImage } = await import("@/components/sections/section-image");
const { ICONS } = await import("@/components/sections/icons");

afterEach(cleanup);

function renderPage(sections: Section[], mode: ContentMode, site = makeSite(), files: string[] = []) {
  const ctx = makeCtx(mode, site, files);
  const page = preparePage("index", makePage(sections), ctx);
  const global = prepareGlobal(site, ctx).value;
  return render(<SectionRenderer extras={withForm} sections={page.sections} site={global} mode={mode} />);
}

const types = (container: HTMLElement) =>
  [...container.querySelectorAll("[data-section]")].map((el) => el.getAttribute("data-section"));

describe("sectionTones", () => {
  it("hero light, stats a blue band, then white and light alternate, restarting after a band", () => {
    expect(sectionTones(["hero", "stats", "text", "split", "cards", "stats", "faq"])).toEqual([
      "light",
      "band",
      "white",
      "light",
      "white",
      "band",
      "white",
    ]);
  });

  it("never gives two neighbours the same background when a section is left out", () => {
    const all = ["hero", "stats", "text", "split", "cards", "icon_grid", "steps", "features", "reviews", "states", "faq", "contact_form"] as const;
    const live = all.filter((t) => t !== "reviews");
    const tones = sectionTones(live);
    for (let i = 1; i < tones.length; i++) {
      if (tones[i] !== "band") expect(tones[i]).not.toBe(tones[i - 1]);
    }
  });
});

describe("SectionRenderer with the real Home content (preview)", () => {
  const site = SiteSchema.parse(realSiteJson);
  const ctx = makeCtx("preview", site);
  const page = preparePage("index", PageSchema.parse(realHome), ctx);
  const global = prepareGlobal(site, ctx).value;

  it("renders every section of index.json in order, with one H1", () => {
    const { container } = render(<SectionRenderer extras={withForm} sections={page.sections} site={global} mode="preview" />);
    expect(types(container)).toEqual(realHome.sections.map((s) => s.type));
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    // Every section with a heading is labelled by it.
    for (const section of container.querySelectorAll("section[aria-labelledby]")) {
      expect(container.querySelector(`#${section.getAttribute("aria-labelledby")}`)).not.toBeNull();
    }
  });

  it("no review note: every section with a review marker is approved (the owner, 2026-12-16); no Reviews (Q11)", () => {
    const { container } = render(<SectionRenderer extras={withForm} sections={page.sections} site={global} mode="preview" />);
    const awaiting = realHome.sections.filter((s) => "review" in s && !("reviewed" in s && s.reviewed === true));
    expect(awaiting).toEqual([]);
    expect(realHome.sections.filter((s) => "review" in s).length).toBeGreaterThan(0);
    expect(screen.queryAllByText(/^Needs review before publishing:/)).toHaveLength(0);
    expect(screen.queryByText(/hidden on the live site/)).toBeNull();
    expect(container.querySelector('[data-section="reviews"]')).toBeNull();
  });

  it("a section of the real Home content without its approval shows the review note in preview", () => {
    const copy = structuredClone(realHome) as { sections: { type: string; reviewed?: boolean }[] };
    delete copy.sections.find((s) => s.type === "faq")!.reviewed;
    const one = preparePage("index", PageSchema.parse(copy), ctx);
    render(<SectionRenderer extras={withForm} sections={one.sections} site={global} mode="preview" />);
    expect(screen.getAllByText(/^Needs review before publishing:/)).toHaveLength(1);
  });

  it("hero: one primary button, the phone as a tel: link, trust line and credentials", () => {
    const { container } = render(<SectionRenderer extras={withForm} sections={page.sections} site={global} mode="preview" />);
    const hero = container.querySelector('[data-section="hero"]') as HTMLElement;
    expect(hero.querySelectorAll(".btn-primary")).toHaveLength(1);
    expect(within(hero).getByRole("link", { name: /Call 214-256-4111/ }).getAttribute("href")).toBe("tel:+12142564111");
    for (const credential of site.business.credentials) expect(within(hero).getByText(credential)).toBeTruthy();
    expect(within(hero).getByText(/on Google/)).toBeTruthy();
    // No photo yet: the neutral placeholder, not an <img>.
    expect(hero.querySelector("img")).toBeNull();
    expect(hero.querySelector(".image-placeholder")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("service cards: the title is the link, to a built page that is prefetched", () => {
    const { container } = render(<SectionRenderer extras={withForm} sections={page.sections} site={global} mode="preview" />);
    const cards = container.querySelector('[data-section="cards"]') as HTMLElement;
    const link = within(cards).getByRole("link", { name: "Tax Services" });
    expect(link.getAttribute("href")).toBe("/services/tax");
    expect(link.getAttribute("data-prefetch")).toBe("on");
    expect(within(cards).queryByText(/learn more/i)).toBeNull();
  });

  it("the firm's answers fill every gap on Home: no yellow marker is left", () => {
    const { container } = render(<SectionRenderer extras={withForm} sections={page.sections} site={global} mode="preview" />);
    // The form marks its own missing variable (no Turnstile key in the test environment): not content.
    const marks = [...container.querySelectorAll("mark.todo")];
    const content = marks.filter((m) => !m.closest('[data-section="contact_form"]'));
    expect(content).toHaveLength(0);
  });

  it("the firm's numbers (Q2, Q3, Q37) and the privacy promise with its lock icon (Q10)", () => {
    const { container } = render(<SectionRenderer extras={withForm} sections={page.sections} site={global} mode="preview" />);
    const stats = container.querySelector('[data-section="stats"]') as HTMLElement;
    for (const value of ["23+", "2000+", "9", "40+"]) expect(within(stats).getByText(value)).toBeTruthy();
    const hero = container.querySelector('[data-section="hero"]') as HTMLElement;
    expect(within(hero).getByText("23+ years experience")).toBeTruthy();
    const features = container.querySelector('[data-section="features"]') as HTMLElement;
    expect(within(features).getByText("Your Privacy Is Our Promise")).toBeTruthy();
    expect(within(features).getByText("9 states, 40+ industries")).toBeTruthy();
    expect(within(features).getByText("English, Bengali")).toBeTruthy();
    const grid = container.querySelector('[data-section="icon_grid"]') as HTMLElement;
    expect(within(grid).getByRole("link", { name: /View all 40\+ industries/ })).toBeTruthy();
  });
});

describe("SectionRenderer rules", () => {
  it("production: no preview notes, hidden sections and optional items left out", () => {
    const sections: Section[] = [
      { type: "text", heading: "About", paragraphs: ["Hello."], review: "check", reviewed: true },
      { type: "reviews", heading: "Reviews", hide_if_todo: true, items: [{ quote: TODO("q"), name: "A", detail: "B" }] },
      {
        type: "features",
        heading: "Why us",
        items: [
          { title: "Kept", text: "Yes.", icon: "user" },
          { title: TODO("promise"), text: "", icon: "tag", optional: true },
        ],
      },
    ];
    const { container } = renderPage(sections, "production");
    expect(types(container)).toEqual(["text", "features"]);
    expect(container.querySelector(".review-note")).toBeNull();
    expect(container.querySelectorAll(".feature-item")).toHaveLength(1);
    expect(container.querySelector("mark.todo")).toBeNull();
  });

  it("every section type of the schema has a component (none is left unbuilt)", () => {
    const { container } = renderPage(
      [
        { type: "booking", heading: "Pick a time" },
        { type: "prose", blocks: [["h2", "Heading"], ["p", "Text."]] },
      ],
      "preview",
    );
    expect(types(container)).toEqual(["booking", "prose"]);
  });

  it("a hero button style that is white on the light hero fails", () => {
    const hero: Section = {
      type: "hero",
      heading: "Hi",
      buttons: [{ label: "Call", action: "call", style: "outline-light" }],
    };
    expect(() => renderPage([hero], "preview")).toThrow(ContentError);
  });
});

describe("contact form (short, Home)", () => {
  const form: Section = { type: "contact_form", variant: "short", heading: "Tell us what you need", text: "Send a message." };

  it("has every field of the short form, labelled, with the required ones marked", () => {
    renderPage([form], "preview");
    // Accessible names, as a screen reader hears them (the "*" is aria-hidden).
    for (const name of ["Name", "Email", "Phone"]) {
      expect(screen.getByRole("textbox", { name }).hasAttribute("required")).toBe(true);
    }
    expect(screen.getByRole("combobox", { name: "Service needed" }).hasAttribute("required")).toBe(true);
    const message = screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    expect(message.required).toBe(false);
    expect(message.maxLength).toBe(2000);
    const group = screen.getByRole("group", { name: /Preferred contact/ });
    expect(within(group).getAllByRole("radio").map((r) => (r as HTMLInputElement).value)).toEqual(["Phone", "Email", "Zoom"]);
    const service = screen.getByRole("combobox", { name: "Service needed" }) as HTMLSelectElement;
    expect([...service.options].map((o) => o.text)).toEqual([
      "Select a service",
      "Accounting & Bookkeeping",
      "Tax Services",
      "Payroll Services",
      "IRS Problem",
      "Business Formation & Consulting",
      "Other",
    ]);
    expect(screen.getByText(/Please do not include Social Security numbers or tax documents\./)).toBeTruthy();
  });

  it("sends (Phase 4): enabled submit button, hidden form name, honeypot hidden, spam check box reserved", () => {
    const { container } = renderPage([form], "preview");
    const button = screen.getByRole("button", { name: "Send Message" }) as HTMLButtonElement;
    expect(button.type).toBe("submit");
    expect(button.disabled).toBe(false);
    expect(screen.queryByText("[Sending is connected in Phase 4]")).toBeNull();
    expect(container.querySelector('input[type="hidden"][name="form"]')?.getAttribute("value")).toBe("home");
    expect(container.querySelector('input[name="website"]')?.closest("[hidden]")).not.toBeNull();
    expect(container.querySelector("form")?.getAttribute("method")).toBe("post");
    expect(container.querySelector("form")?.hasAttribute("action")).toBe(false);
    expect(container.querySelector(".lead-form-verify .turnstile-box")).not.toBeNull();
    expect(container.querySelector('[role="alert"]')?.textContent).toBe("");
    // Nothing from Cloudflare until the visitor shows interest in the form.
    expect(document.querySelector('script[src*="challenges.cloudflare.com"]')).toBeNull();
  });

  it("only a page that passes the form can show one: the shared renderer does not import it", () => {
    const ctx = makeCtx("preview", makeSite(), []);
    const page = preparePage("index", makePage([form]), ctx);
    const global = prepareGlobal(makeSite(), ctx).value;
    expect(() => render(<SectionRenderer sections={page.sections} site={global} mode="preview" />)).toThrow(ContentError);
  });

  describe("launch guard: a production build is refused while the form cannot work", () => {
    // Made up for the test, not a key; and Cloudflare's published Turnstile testing secret.
    const STUB_TURNSTILE_SECRET = "0x4AAAAAAABkMYinukE8nzYsecret";
    const TURNSTILE_TESTING_SECRET = "1x0000000000000000000000000000000AA";
    const real = {
      NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
      SUPABASE_SECRET_KEY: "sb_secret_value",
      RESEND_API_KEY: "re_value",
      LEADS_FROM_EMAIL: "Website <leads@mail.example.com>",
      LEADS_NOTIFY_EMAIL: "info@example.com",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0x4AAAAAAABkMYinukE8nzY",
      TURNSTILE_SECRET_KEY: STUB_TURNSTILE_SECRET,
    };
    afterEach(() => vi.unstubAllEnvs());
    const stub = (env: Record<string, string>) => {
      for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    };

    it("a missing form variable stops the build", () => {
      stub({ ...real, RESEND_API_KEY: "" });
      expect(() => renderPage([form], "production")).toThrow(/RESEND_API_KEY is not set/);
    });

    it("a Turnstile testing key stops the build", () => {
      stub({ ...real, TURNSTILE_SECRET_KEY: TURNSTILE_TESTING_SECRET });
      expect(() => renderPage([form], "production")).toThrow(/testing key/);
    });

    it("with every variable set, the form renders in production", () => {
      stub(real);
      expect(() => renderPage([form], "production")).not.toThrow();
    });
  });
});

describe("SectionImage", () => {
  const image = { file: "photos/a.jpg", alt: "A photo", ref: "AI-01" };

  it("an existing photo: next/image with its alt text, sizes and preload when asked", () => {
    render(<SectionImage image={{ ...image, exists: true }} ratio="4/3" sizes="500px" preload mode="preview" />);
    const img = screen.getByRole("img", { name: "A photo" });
    expect(img.getAttribute("src")).toBe("/images/photos/a.jpg");
    expect(img.getAttribute("sizes")).toBe("500px");
    expect(img.getAttribute("data-preload")).toBe("yes");
  });

  it("a missing required photo: yellow placeholder naming the file (preview)", () => {
    render(<SectionImage image={{ ...image, required: true, exists: false }} ratio="4/3" sizes="500px" mode="preview" />);
    expect(screen.getByText("[Photo missing: public/images/photos/a.jpg]")).toBeTruthy();
  });

  it("a missing optional photo, preview: decorative illustration, no image, same box", () => {
    const { container } = render(
      <SectionImage image={{ ...image, exists: false }} ratio="3/2" sizes="500px" mode="preview" />,
    );
    const box = container.firstElementChild as HTMLElement;
    expect(box.getAttribute("aria-hidden")).toBe("true");
    expect(box.className).toContain("ratio-3-2");
    expect(container.querySelector("img")).toBeNull();
  });

  it("a missing optional photo, production: nothing at all (owner decision F1)", () => {
    const { container } = render(
      <SectionImage image={{ ...image, exists: false }} ratio="3/2" sizes="500px" mode="production" />,
    );
    expect(container.innerHTML).toBe("");
  });
});

describe("icons", () => {
  it("every icon key in the schema has a Lucide icon", () => {
    for (const key of ICON_KEYS) expect(ICONS[key], key).toBeTruthy();
  });
});
