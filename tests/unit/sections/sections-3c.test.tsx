// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import realAbout from "../../../content/pages/about.json";
import realCareer from "../../../content/pages/career.json";
import realContact from "../../../content/pages/contact.json";
import realDisclaimer from "../../../content/pages/disclaimer.json";
import realFreeConsultation from "../../../content/pages/free-consultation.json";
import realIndustries from "../../../content/pages/industries.json";
import realPrivacy from "../../../content/pages/privacy.json";
import realTax from "../../../content/pages/services/tax.json";
import realThankYou from "../../../content/pages/thank-you.json";
import realSiteJson from "../../../content/site.json";
import { PageSchema, SiteSchema, type PageKey, type Section, type Site } from "@/lib/content/schema";
import { prepareGlobal, preparePage, type ContentMode } from "@/lib/content/rules";
import { TODO, makeCtx, makePage, makeSite } from "../content/fixtures";

/*
 * Phase 3c: the prose and booking sections, the full and call-back lead forms with
 * the contact details and the optional map, the Privacy Policy link under every
 * form, and the owner decisions on the Phase 3b review (F1, F6, F8/F9, F12).
 */

vi.mock("server-only", () => ({}));
// The form's Server Action is never called here (tests/unit/forms covers it).
vi.mock("@/actions/submit-lead", () => ({ submitLead: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, prefetch, ...props }: ComponentProps<"a"> & { href: string; prefetch?: boolean }) => (
    <a href={href} data-prefetch={prefetch === false ? "off" : "on"} {...props} />
  ),
}));
vi.mock("next/image", () => ({
  default: ({ alt, src, width, height, sizes }: ComponentProps<"img">) => (
    // eslint-disable-next-line @next/next/no-img-element -- a stand-in for next/image in tests
    <img alt={alt} src={String(src)} width={width} height={height} sizes={sizes} />
  ),
  getImageProps: ({ src, alt, width, height, sizes }: { src: string; alt: string; width: number; height: number; sizes: string }) => ({
    props: { src, alt, width, height, sizes, srcSet: `${src}?w=640 640w` },
  }),
}));

const { SectionRenderer } = await import("@/components/sections/section-renderer");
const { ContactFormSection } = await import("@/components/sections/contact-form-section");
/** The pages with a form pass it in (PageExtras.contactForm). */
const withForm = { contactForm: ContactFormSection };

afterEach(cleanup);

const realSite = SiteSchema.parse(realSiteJson);

function renderReal(key: PageKey, json: unknown, site: Site = realSite, mode: ContentMode = "preview") {
  const ctx = makeCtx(mode, site);
  const page = preparePage(key, PageSchema.parse(json), ctx);
  const global = prepareGlobal(site, ctx).value;
  return render(<SectionRenderer extras={withForm} sections={page.sections} site={global} mode={mode} idPrefix={`page-${key}`} />);
}

function renderPage(sections: Section[], mode: ContentMode, site = makeSite(), files: string[] = []) {
  const ctx = makeCtx(mode, site, files);
  const page = preparePage("about", makePage(sections), ctx);
  const global = prepareGlobal(site, ctx).value;
  return render(<SectionRenderer extras={withForm} sections={page.sections} site={global} mode={mode} />);
}

const section = (container: HTMLElement, type: string) =>
  container.querySelector(`[data-section="${type}"]`) as HTMLElement;

describe("prose (Privacy Policy, Disclaimer)", () => {
  for (const [key, json] of [
    ["privacy", realPrivacy],
    ["disclaimer", realDisclaimer],
  ] as const) {
    it(`${key}: every block of the JSON, in order, as H2 and paragraphs; approved, so no review note`, () => {
      const { container } = renderReal(key, json);
      const prose = section(container, "prose");
      const blocks = json.sections.find((s) => s.type === "prose")!.blocks as [string, string][];
      const rendered = [...prose.querySelectorAll(".prose-legal > *")].map((el) => el.tagName.toLowerCase());
      expect(rendered).toEqual(blocks.map(([tag]) => tag));
      // The Disclaimer was approved on 2026-12-13 (Q42). The Privacy Policy, with its
      // "Third-party services" paragraph (D40), on 2026-12-16 (the owner: the firm's review is complete).
      expect(json.sections.find((s) => s.type === "prose")).toMatchObject({ reviewed: true });
      expect(within(prose).queryByText(/^Needs review before publishing:/)).toBeNull();
      // One H1 on the page (the banner); prose headings are H2.
      expect(container.querySelectorAll("h1")).toHaveLength(1);
    });
  }

  it("missing information inside the legal text shows as yellow markers, variables are filled", () => {
    const { container } = renderReal("privacy", realPrivacy);
    const prose = section(container, "prose");
    // None left: the Third-party services paragraph is in place (D40).
    // The "Last updated" line is gone (Q28).
    expect(prose.querySelectorAll("mark.todo").length).toBe(0);
    const thirdParty = [...prose.querySelectorAll("p")].find((p) => p.textContent?.startsWith("We use a small number"));
    expect(thirdParty?.textContent).toContain("when a form comes into view on your screen or you start to use it");
    expect(thirdParty?.textContent).toContain("Google Maps, Google reviews, Facebook and our client portal");
    expect(prose.textContent).not.toMatch(/Last updated/);
    // Variables are filled; the firm's email and phone are tap links inside the sentence (critique F5).
    const contact = [...prose.querySelectorAll("p")].find((p) => p.textContent?.includes("info@shcpausa.com or 214-256-4111"));
    expect(contact).toBeTruthy();
    expect(within(contact!).getByRole("link", { name: "info@shcpausa.com" }).getAttribute("href")).toBe("mailto:info@shcpausa.com");
    expect(within(contact!).getByRole("link", { name: "214-256-4111" }).getAttribute("href")).toBe("tel:+12142564111");
  });

  it("no blocks: nothing is drawn", () => {
    const { container } = renderPage([{ type: "prose", blocks: [] }], "preview");
    expect(section(container, "prose").querySelector(".prose-legal")).toBeNull();
  });
});

describe("booking (/free-consultation)", () => {
  it("Free Consultation: no booking section (Q26, D31); the banner line (D34), What to expect, then the call-back form", () => {
    const { container } = renderReal("free-consultation", realFreeConsultation);
    expect(section(container, "booking")).toBeNull();
    expect(section(container, "banner").querySelector(".banner-text")?.textContent).toBe(
      "Free consultations are approximately 30 minutes with the CPA and are available both in person and online, by appointment.",
    );
    expect([...container.querySelectorAll("[data-section]")].map((s) => s.getAttribute("data-section"))).toEqual([
      "banner",
      "text",
      "contact_form",
    ]);
    // The booking number (D31) and the firm's email are tap links; the main number is not in this text.
    const whatToExpect = section(container, "text");
    expect(within(whatToExpect).getByRole("heading", { name: "What to expect" })).toBeTruthy();
    expect(within(whatToExpect).getByRole("link", { name: "945-230-8904" }).getAttribute("href")).toBe("tel:+19452308904");
    expect(within(whatToExpect).getByRole("link", { name: "info@shcpausa.com" }).getAttribute("href")).toBe(
      "mailto:info@shcpausa.com",
    );
    expect(whatToExpect.querySelectorAll("p")).toHaveLength(3);
    expect(whatToExpect.textContent).not.toContain("214-256-4111");
    // The form marks its own missing variable (no Turnstile key in the test environment): not content.
    const marks = [...container.querySelectorAll("mark.todo")];
    expect(marks.filter((m) => !m.closest('[data-section="contact_form"]'))).toEqual([]);
    expect(section(container, "contact_form")).not.toBeNull();
  });

  it('links.booking_url is "NONE" (Q26): a page with a booking section is refused', () => {
    expect(realSite.links.booking_url).toBe("NONE");
    expect(() =>
      preparePage(
        "free-consultation",
        makePage([{ type: "booking", heading: "Pick a time" }]),
        makeCtx("preview", realSite),
      ),
    ).toThrow(/booking_url/);
  });

  it("while links.booking_url is a TODO: the yellow marker in the frame's place, no iframe, Call still there", () => {
    const todoSite = makeSite((s) => (s.links.booking_url = TODO("Online booking link")));
    const { container } = renderPage([{ type: "booking", heading: "Pick a time" }], "preview", todoSite);
    const booking = section(container, "booking");
    expect(booking.querySelector("iframe")).toBeNull();
    expect(within(booking).getByText(/Booking link missing: links\.booking_url/)).toBeTruthy();
    expect(within(booking).getByText("Prefer to talk now?")).toBeTruthy();
    expect(within(booking).getByRole("link", { name: /Call 555-0100/ }).getAttribute("href")).toBe("tel:+15550100");
  });

  it("a TODO booking link blocks launch (the production build is refused)", () => {
    const todoSite = makeSite((s) => (s.links.booking_url = TODO("Online booking link")));
    const booking = makePage([{ type: "booking", heading: "Pick a time" }]);
    const page = preparePage("free-consultation", booking, makeCtx("production", todoSite));
    expect(page.findings.some((f) => f.blocksLaunch && f.path.endsWith(".url"))).toBe(true);
  });

  it("with a real link: a lazy iframe with its name, an Open booking page button (new tab), one primary button", () => {
    const { container } = renderPage([{ type: "booking", heading: "Pick a time", text: "Choose a time." }], "preview");
    const booking = section(container, "booking");
    const frame = booking.querySelector("iframe")!;
    expect(frame.getAttribute("src")).toBe("https://book.example.com");
    expect(frame.getAttribute("loading")).toBe("lazy");
    expect(frame.getAttribute("title")).toBe("Booking calendar");
    const open = within(booking).getByRole("link", { name: /Open booking page/ });
    expect(open.getAttribute("href")).toBe("https://book.example.com");
    expect(open.getAttribute("target")).toBe("_blank");
    expect(open.getAttribute("rel")).toContain("noopener");
    expect(open.textContent).toContain("(opens in a new tab)");
    expect(booking.querySelectorAll(".btn-primary")).toHaveLength(1);
  });

  it("production with a real link: no preview marker", () => {
    const { container } = renderPage([{ type: "booking", heading: "Pick a time" }], "production");
    expect(section(container, "booking").querySelector("mark.todo")).toBeNull();
  });
});

describe("the firm's answers of 2026-12-14 (D36, D37, D48, D50, D45, D23)", () => {
  it("Contact: the reply time before the documents line (D36); Visiting our office after the form (D37)", () => {
    const { container } = renderReal("contact", realContact);
    expect(section(container, "contact_form").textContent).toContain(
      "We reply within one business day. Please don't send tax documents through this form.",
    );
    expect([...container.querySelectorAll("[data-section]")].map((s) => s.getAttribute("data-section"))).toEqual([
      "banner",
      "contact_form",
      "text",
      "states",
    ]);
    const visit = section(container, "text");
    expect(within(visit).getByRole("heading", { name: "Visiting our office" })).toBeTruthy();
    expect(visit.querySelectorAll("p")).toHaveLength(1);
    expect(visit.textContent).toContain("directions to the building entrance and Suite 914.");
  });

  it("Thank You: a reply within one business day (D36)", () => {
    const { container } = renderReal("thank-you", realThankYou);
    expect(section(container, "banner").querySelector(".banner-text")?.textContent).toBe(
      "We received your message and will reply within one business day.",
    );
  });

  it("Career: no openings, then the resume line with a tap link, then the equal-opportunity line (D48, D50)", () => {
    const { container } = renderReal("career", realCareer);
    const work = section(container, "text");
    const lines = [...work.querySelectorAll("p")].map((p) => p.textContent);
    expect(lines).toEqual([
      "No openings right now. Please check back for future career opportunities.",
      "To apply, send your resume to info@shcpausa.com.",
      expect.stringMatching(/^We are an equal-opportunity employer and welcome applicants from all backgrounds\./),
    ]);
    expect(within(work).getByRole("link", { name: "info@shcpausa.com" }).getAttribute("href")).toBe("mailto:info@shcpausa.com");
  });

  it("Tax: the first step is Free consultation (D45); the extension question is back (D23)", () => {
    const { container } = renderReal("services/tax", realTax);
    expect(section(container, "steps").querySelector("h3")?.textContent).toBe("Free consultation");
    const faq = section(container, "faq");
    expect(within(faq).getByText("Can you file an extension?")).toBeTruthy();
    expect(faq.textContent).toContain("Yes. We file extensions for our clients, and there is no fee for an extension.");
  });
});

describe("contact form, full variant (/contact)", () => {
  it("heading, then the details (address, hours, directions), then the form; headings in order (h2, then h3)", () => {
    const { container } = renderReal("contact", realContact);
    const el = section(container, "contact_form");
    const h2 = el.querySelector("h2")!;
    const details = el.querySelector(".contact-details")!;
    const form = el.querySelector("form")!;
    const follows = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(follows(h2, details)).toBe(true);
    expect(follows(details, form)).toBe(true);
    const levels = [...el.querySelectorAll("h1, h2, h3, h4")].map((h) => Number(h.tagName[1]));
    for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
    expect(levels[0]).toBe(2);
  });

  it("every field of docs/02 in order, labelled, required ones marked, the contact form name", () => {
    const { container } = renderReal("contact", realContact);
    const form = section(container, "contact_form").querySelector("form")!;
    const names = [...form.querySelectorAll("input:not([type=hidden]), select, textarea")]
      .filter((el) => !el.closest("[hidden]"))
      .map((el) => (el as HTMLInputElement).name);
    expect([...new Set(names)]).toEqual([
      "first_name",
      "last_name",
      "company",
      "email",
      "phone",
      "preferred_contact",
      "service",
      "industry",
      "message",
      "heard_about",
      "reminders",
    ]);
    for (const name of ["First name", "Last name", "Email", "Phone"]) {
      expect(screen.getByRole("textbox", { name }).hasAttribute("required")).toBe(true);
    }
    for (const name of ["Company name", "Message"]) {
      expect(screen.getByRole("textbox", { name }).hasAttribute("required")).toBe(false);
    }
    expect(screen.getByRole("combobox", { name: "Service needed" }).hasAttribute("required")).toBe(true);
    expect(screen.getByRole("combobox", { name: "Industry" }).hasAttribute("required")).toBe(false);
    expect(screen.getByRole("checkbox", { name: "Send me tax deadline reminders and tips" })).toBeTruthy();
    expect(form.querySelector('input[name="form"]')?.getAttribute("value")).toBe("contact");
    expect((screen.getByRole("button", { name: "Send Message" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("industry: the empty first option (its example text), then Individual / Family, every industry A–Z, then Other", () => {
    renderReal("contact", realContact);
    const select = screen.getByRole("combobox", { name: "Industry" }) as HTMLSelectElement;
    const options = [...select.options].map((o) => o.text);
    const names = realSite.industries.flatMap((g) => g.items.map((i) => (typeof i === "string" ? i : i.name)));
    const all = names.sort((a, b) => a.localeCompare(b, "en"));
    expect(options).toEqual([realSite.forms.labels.placeholders.industry, "Individual / Family", ...all, "Other"]);
    // Still empty: nothing is chosen until the visitor picks an industry.
    expect(select.options[0].value).toBe("");
    expect(select.value).toBe("");
  });

  it("how did you hear about us: the empty first option (its example text), then the options of site.json", () => {
    renderReal("contact", realContact);
    const select = screen.getByRole("combobox", { name: "How did you hear about us?" }) as HTMLSelectElement;
    const options = [...select.options];
    expect(options.map((o) => o.text)).toEqual([realSite.forms.labels.placeholders.heard_about, ...realSite.forms.labels.heard_about_options]);
    expect(options[0].value).toBe("");
    expect(select.value).toBe("");
  });

  it("contact details beside the form: address, phone, fax, email, hours, directions in a new tab", () => {
    const { container } = renderReal("contact", realContact);
    const details = section(container, "contact_form").querySelector(".contact-details") as HTMLElement;
    expect(within(details).getByText(/100 North Central Expressway, Suite 914/)).toBeTruthy();
    expect(within(details).getByRole("link", { name: "214-256-4111" }).getAttribute("href")).toBe("tel:+12142564111");
    expect(within(details).getByText("214-279-0011")).toBeTruthy();
    expect(within(details).getByRole("link", { name: "info@shcpausa.com" }).getAttribute("href")).toBe("mailto:info@shcpausa.com");
    expect(within(details).getByText("Mon–Fri 9:00 AM–5:00 PM")).toBeTruthy();
    const directions = within(details).getByRole("link", { name: /Get directions/ });
    expect(directions.getAttribute("href")).toBe(realSite.business.map_link);
    expect(directions.getAttribute("target")).toBe("_blank");
    // "Get directions" is a row of the address list like the others, with its own icon.
    const row = directions.closest(".contact-details-row") as HTMLElement;
    expect(row).not.toBeNull();
    expect(row.parentElement).toBe(details.querySelector("address.contact-details-list"));
    expect(row.classList.contains("contact-details-row-center")).toBe(true);
    expect(row.querySelector(".contact-details-icon[aria-hidden='true'] svg.lucide-navigation")).not.toBeNull();
    expect(details.querySelector(".contact-details-directions")).toBeNull();
    expect(container.querySelector(".contact-with-aside")).not.toBeNull();
  });

  it("map: left out in both modes while links.map_embed_url is a TODO, and never a launch blocker", () => {
    for (const mode of ["preview", "production"] as const) {
      const { value, findings } = prepareGlobal(realSite, makeCtx(mode, realSite));
      expect(value.mapEmbedUrl).toBeNull();
      const map = findings.find((f) => f.path === "links.map_embed_url");
      expect(map?.blocksLaunch).toBe(false);
    }
    const { container } = renderReal("contact", realContact);
    expect(container.querySelector(".map-details")).toBeNull();
  });

  it("map with a real link: closed <details> \"Show map\", a lazy iframe with its name", () => {
    const site = makeSite();
    const { container } = renderPage([{ type: "contact_form", variant: "full", heading: "Send us a message", with_details: true }], "preview", site);
    const details = container.querySelector("details.map-details") as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details.querySelector("summary")?.textContent).toBe("Show map");
    const frame = details.querySelector("iframe")!;
    expect(frame.getAttribute("src")).toBe(site.links.map_embed_url);
    expect(frame.getAttribute("loading")).toBe("lazy");
    expect(frame.getAttribute("title")).toBe("Map of our office");
  });
});

describe("contact form, call-back variant (/free-consultation)", () => {
  it("name, phone, service, best time to call; Request a Call; the callback form name", () => {
    const { container } = renderReal("free-consultation", realFreeConsultation);
    const form = section(container, "contact_form").querySelector("form")!;
    const names = [...form.querySelectorAll("input:not([type=hidden]), select, textarea")]
      .filter((el) => !el.closest("[hidden]"))
      .map((el) => (el as HTMLInputElement).name);
    expect(names).toEqual(["name", "phone", "service", "best_time"]);
    expect(form.querySelector('input[name="form"]')?.getAttribute("value")).toBe("callback");
    expect((within(form).getByRole("button", { name: "Request a Call" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("best time to call: a select, not required, Any time by default, then Morning and Afternoon", () => {
    renderReal("free-consultation", realFreeConsultation);
    const select = screen.getByRole("combobox", { name: "Best time to call" }) as HTMLSelectElement;
    expect(select.required).toBe(false);
    expect([...select.options].map((o) => o.text)).toEqual(["Any time", "Morning", "Afternoon"]);
    expect(select.value).toBe("Any time");
  });

  it("the photo slot is the real photo of Shafiq Hasan (REAL-01), not required", () => {
    const callback = realFreeConsultation.sections.find((s) => s.type === "contact_form")!;
    expect(callback.image).toEqual({ file: "photos/shafiq-hasan-cpa.jpg", alt: "Shafiq Hasan, CPA, President", ref: "REAL-01" });
  });

  it("until the photo arrives (preview): a portrait person outline, never the bar-chart drawing", () => {
    const { container } = renderReal("free-consultation", realFreeConsultation);
    const media = section(container, "contact_form").querySelector(".contact-media") as HTMLElement;
    expect(media.className).toContain("ratio-4-5");
    expect(media.querySelector(".image-placeholder-person")).not.toBeNull();
    expect(media.querySelector(".image-placeholder-art")).toBeNull();
  });
});

describe("Privacy Policy link under the consent line", () => {
  for (const variant of ["short", "full", "callback"] as const) {
    it(`${variant}: links to /privacy with the footer's label`, () => {
      const { container } = renderPage([{ type: "contact_form", variant, heading: "Form" }], "preview", makeSite((s) => {
        s.footer.quick_links.push({ label: "Privacy Policy", page: "privacy" });
      }));
      const consent = container.querySelector(".lead-form-consent") as HTMLElement;
      expect(within(consent).getByText(/By sending this form you agree/)).toBeTruthy();
      expect(within(consent).getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe("/privacy");
    });
  }
});

describe("owner decisions on the Phase 3b review", () => {
  const missing = { file: "photos/missing.jpg", alt: "A photo", ref: "AI-04" };

  it("F1, production: a missing optional photo drops the image column (banner, split, highlights, hero)", () => {
    const { container } = renderPage(
      [
        { type: "banner", heading: "Tax Services", image: missing },
        { type: "split", heading: "Who we are", paragraphs: ["Text."], image: missing },
        { type: "highlights", heading: "Industries", items: [{ title: "Retail", text: "Text.", image: missing }] },
      ],
      "production",
    );
    expect(container.querySelector(".image-placeholder")).toBeNull();
    expect(container.querySelector(".banner-with-media")).toBeNull();
    expect(container.querySelector(".split-grid")).toBeNull();
    expect(container.querySelector(".split-text-only")).not.toBeNull();
    expect(container.querySelector(".highlight-row-text")).not.toBeNull();
    const hero = renderPage([{ type: "hero", heading: "Hi", buttons: [], image: missing }], "production").container;
    expect(hero.querySelector(".hero-with-media")).toBeNull();
    expect(hero.querySelector(".image-placeholder")).toBeNull();
  });

  it("F1, preview: the placeholder stays, so the gap is visible", () => {
    const { container } = renderPage([{ type: "split", heading: "Who we are", paragraphs: ["Text."], image: missing }], "preview");
    expect(container.querySelector(".split-grid .image-placeholder")).not.toBeNull();
  });

  it("F1, a photo that exists is always shown", () => {
    const { container } = renderPage(
      [{ type: "split", heading: "Who we are", paragraphs: ["Text."], image: missing }],
      "production",
      makeSite(),
      ["photos/missing.jpg"],
    );
    expect(container.querySelector(".split-grid img")).not.toBeNull();
  });

  it("F3: no license line on the service banners", () => {
    const { container } = renderReal("services/tax", realTax);
    expect(section(container, "banner").textContent).not.toContain("License");
  });

  it("F6: on About the owner's profile comes right after the banner, before the firm story", () => {
    expect(realAbout.sections.map((s) => s.type)).toEqual(["banner", "profile", "text", "split", "features"]);
  });

  it("F9: grouped industries carry the icon once beside each group heading", () => {
    const { container } = renderReal("industries", realIndustries);
    const grid = section(container, "icon_grid");
    expect(grid.querySelectorAll(".industry-group-title .industry-group-icon")).toHaveLength(realSite.industries.length);
    expect(grid.querySelectorAll(".industry-grid-grouped")).toHaveLength(realSite.industries.length);
  });

  it("an industry with its own icon shows it; the others, and the group heading, keep the group's", () => {
    const { container } = renderReal("industries", realIndustries);
    const group = [...section(container, "icon_grid").querySelectorAll(".industry-group")].find((g) =>
      g.querySelector(".industry-group-title")?.textContent?.includes("Real Estate, Construction & Transportation"),
    ) as HTMLElement;
    expect(group.querySelector(".industry-group-title svg")?.classList.contains("lucide-truck")).toBe(true);
    const icons = Object.fromEntries(
      [...group.querySelectorAll(".industry-tile")].map((t) => [
        t.textContent,
        t.querySelector("svg")?.classList.contains("lucide-building-2") ? "building" : t.querySelector("svg")?.classList.contains("lucide-truck") ? "truck" : "?",
      ]),
    );
    expect(icons).toEqual({
      "Real Estate Agents": "building",
      "Rental Properties": "building",
      "Property Management": "building",
      Construction: "building",
      "Trucking & Transportation": "truck",
      Logistics: "truck",
      "Shipping & Delivery": "truck",
      "Auto Services": "truck",
    });
  });

  it("F12: the pricing note carries the Free Consultation button, the section's one primary", () => {
    // Every service page has it again, with the firm's fee sentence (D17).
    const real = section(renderReal("services/tax", realTax).container, "pricing_note");
    expect(within(real).getByRole("heading", { name: "Pricing" })).toBeTruthy();
    expect(within(real).getByRole("link", { name: "Free Consultation" }).getAttribute("href")).toBe("/free-consultation");
    cleanup();
    const { container } = renderPage([{ type: "pricing_note", heading: "Pricing", text: "Fixed fee." }], "preview");
    const pricing = section(container, "pricing_note");
    const button = within(pricing).getByRole("link", { name: "Free Consultation" });
    expect(button.getAttribute("href")).toBe("/free-consultation");
    expect(pricing.querySelectorAll(".btn-primary")).toHaveLength(1);
  });
});

describe("sitemap.xml and robots.txt (docs/03-CONTENT.md \"Two modes\")", () => {
  async function load(mode: ContentMode) {
    vi.stubEnv("CONTENT_MODE", mode);
    vi.resetModules();
    const sitemap = (await import("@/app/sitemap")).default;
    const robots = (await import("@/app/robots")).default;
    return { sitemap, robots };
  }

  it("preview: robots.txt disallows everything, the sitemap is empty", async () => {
    const { sitemap, robots } = await load("preview");
    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
    expect(sitemap()).toEqual([]);
    vi.unstubAllEnvs();
  });

  it("production: every page that is not noindex, at the domain; robots allows all but /admin", async () => {
    // The real content is not ready for production yet; the page loader would refuse
    // it. Stand the loader in with launch-ready pages to test the shape alone.
    vi.stubEnv("CONTENT_MODE", "production");
    vi.resetModules();
    vi.doMock("@/lib/content", async () => {
      const actual = await vi.importActual<typeof import("@/lib/content")>("@/lib/content/schema");
      const noindex = new Set(["thank-you", "404"]);
      return {
        PAGE_KEYS: actual.PAGE_KEYS,
        getContentMode: () => "production",
        getSite: () => ({ site: { domain: "https://www.shcpausa.com" } }),
        getPage: (key: string) => ({ noindex: noindex.has(key) }),
      };
    });
    const sitemap = (await import("@/app/sitemap")).default;
    const robots = (await import("@/app/robots")).default;
    const urls = sitemap().map((e) => e.url);
    expect(urls).toContain("https://www.shcpausa.com/");
    expect(urls).toContain("https://www.shcpausa.com/services/tax");
    expect(urls).toContain("https://www.shcpausa.com/privacy");
    expect(urls).not.toContain("https://www.shcpausa.com/thank-you");
    expect(urls.some((u) => u.includes("404"))).toBe(false);
    expect(urls).toHaveLength(14);
    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: "/admin" },
      sitemap: "https://www.shcpausa.com/sitemap.xml",
    });
    vi.doUnmock("@/lib/content");
    vi.unstubAllEnvs();
  });

  it("a TODO in a preview link field never reaches a URL", () => {
    // Guard for the derived booking url: a TODO is an empty attribute, not marker text.
    const page = preparePage(
      "about",
      makePage([{ type: "booking", heading: "Pick a time" }]),
      makeCtx("preview", makeSite((s) => (s.links.booking_url = TODO("link")))),
    );
    expect((page.sections[0].section as { url: string }).url).toBe("");
  });
});
