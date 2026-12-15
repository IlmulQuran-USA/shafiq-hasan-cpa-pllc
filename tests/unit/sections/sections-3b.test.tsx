// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import realAbout from "../../../content/pages/about.json";
import realIndustries from "../../../content/pages/industries.json";
import realServices from "../../../content/pages/services.json";
import realTax from "../../../content/pages/services/tax.json";
import realSiteJson from "../../../content/site.json";
import { PageSchema, SiteSchema, type PageKey, type Section } from "@/lib/content/schema";
import { prepareGlobal, preparePage, type ContentMode } from "@/lib/content/rules";
import { TODO, makeCtx, makePage, makeSite } from "../content/fixtures";

/*
 * Phase 3b section types (banner, profile, team, quotes, checklist, pricing_note,
 * highlights) and the service-page extras, with the real content of About, Services,
 * Tax Services and Industries, plus the rules each one must keep.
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
    props: { src, alt, width, height, sizes, srcSet: `${src}?w=640 640w, ${src}?w=1200 1200w` },
  }),
}));

const { SectionRenderer } = await import("@/components/sections/section-renderer");
const { serviceExtras } = await import("@/lib/site/service-extras");
const { breadcrumbJsonLd } = await import("@/lib/site/json-ld");

afterEach(cleanup);

const realSite = SiteSchema.parse(realSiteJson);

function renderReal(key: PageKey, json: unknown, withExtras = false, files: string[] = []) {
  const ctx = makeCtx("preview", realSite, files);
  const page = preparePage(key, PageSchema.parse(json), ctx);
  const global = prepareGlobal(realSite, ctx).value;
  const extras = withExtras ? serviceExtras(global, key as "services/tax") : undefined;
  return render(<SectionRenderer sections={page.sections} site={global} mode="preview" extras={extras} />);
}

function renderPage(sections: Section[], mode: ContentMode, files: string[] = []) {
  const site = makeSite();
  const ctx = makeCtx(mode, site, files);
  const page = preparePage("about", makePage(sections), ctx);
  const global = prepareGlobal(site, ctx).value;
  return render(<SectionRenderer sections={page.sections} site={global} mode={mode} />);
}

const types = (container: HTMLElement) =>
  [...container.querySelectorAll("[data-section]")].map((el) => el.getAttribute("data-section"));

describe("About (real content, preview)", () => {
  it("every section in order, one H1 in the banner, every section labelled by its heading", () => {
    const { container } = renderReal("about", realAbout);
    expect(types(container)).toEqual(realAbout.sections.map((s) => s.type));
    const h1s = container.querySelectorAll("h1");
    expect(h1s).toHaveLength(1);
    expect(h1s[0].closest("[data-section]")?.getAttribute("data-section")).toBe("banner");
    for (const section of container.querySelectorAll("section[aria-labelledby]")) {
      expect(container.querySelector(`#${section.getAttribute("aria-labelledby")}`)).not.toBeNull();
    }
  });

  it("banner: Free Consultation is the one primary button, Call is the outline beside it", () => {
    const { container } = renderReal("about", realAbout);
    const banner = container.querySelector('[data-section="banner"]') as HTMLElement;
    expect(banner.querySelectorAll(".btn-primary")).toHaveLength(1);
    expect(within(banner).getByRole("link", { name: "Free Consultation" }).getAttribute("href")).toBe("/free-consultation");
    const call = within(banner).getByRole("link", { name: /Call 214-256-4111/ });
    expect(call.getAttribute("href")).toBe("tel:+12142564111");
    expect(call.className).toContain("btn-outline");
    // No breadcrumbs and no credentials outside the service pages.
    expect(banner.querySelector("nav")).toBeNull();
    expect(banner.querySelector(".banner-credentials")).toBeNull();
  });

  it("the mission is not labelled twice (no eyebrow repeating the heading)", () => {
    const { container } = renderReal("about", realAbout);
    const text = container.querySelector('[data-section="text"]') as HTMLElement;
    expect(text.querySelector(".eyebrow")).toBeNull();
  });

  it("profile without the photo (Q7): no photo slot at all; the firm's sentence (D6), facts, credentials and quote", () => {
    const { container } = renderReal("about", realAbout);
    const profile = container.querySelector('[data-section="profile"]') as HTMLElement;
    // Not required any more: no yellow marker, no placeholder box, no image column.
    expect(profile.querySelector(".profile-media, .section-media, .image-missing, .image-placeholder, img")).toBeNull();
    expect(profile.querySelector(".profile-grid")?.classList.contains("profile-no-photo")).toBe(true);
    expect(profile.querySelector('link[rel="preload"]')).toBeNull();
    // The firm's own sentence in place of a bio (D6), and nothing else.
    expect([...profile.querySelectorAll(".prose-block p")].map((p) => p.textContent)).toEqual([
      "Firm established in 2010. Shafiq Hasan has over 23 years of experience.",
    ]);
    // "Licensed CPA since" is gone (Q5); the three others stay, with the firm's values.
    expect([...profile.querySelectorAll(".profile-fact dt")].map((d) => d.textContent)).toEqual([
      "Years experience",
      "Languages",
      "How we work",
    ]);
    expect(within(profile).getByText("23+")).toBeTruthy();
    expect(within(profile).getByText("English, Bengali")).toBeTruthy();
    expect(within(profile).getByText("In person or online")).toBeTruthy();
    // The license line is "NONE" (Q4): the list holds the credentials only, no marker.
    expect([...profile.querySelectorAll(".profile-credentials li")].map((li) => li.textContent)).toEqual(
      realSite.business.credentials,
    );
    expect(profile.querySelector("mark.todo")).toBeNull();
    expect(profile.querySelector("blockquote")?.textContent).toMatch(/^Financial freedom/);
  });

  it("profile with the photo: the phone layout class and a 104px size on phones; none while it is missing", () => {
    const missing = renderReal("about", realAbout).container.querySelector(".profile-grid") as HTMLElement;
    expect(missing.classList.contains("profile-has-photo")).toBe(false);
    cleanup();
    // When the file is added it shows again, with no change to the content or the code.
    const { container } = renderReal("about", realAbout, false, ["photos/shafiq-hasan-cpa.jpg"]);
    const grid = container.querySelector(".profile-grid") as HTMLElement;
    expect(grid.classList.contains("profile-has-photo")).toBe(true);
    expect(grid.classList.contains("profile-no-photo")).toBe(false);
    const img = grid.querySelector(".profile-media img") as HTMLImageElement;
    expect(img.getAttribute("alt")).toBe("Shafiq Hasan, CPA, President");
    expect(img.getAttribute("sizes")).toMatch(/^\(max-width: 760px\) 104px, /);
    // The heading is the copy's first child: on phones it sits beside the photo (globals.css).
    expect(grid.querySelector(".profile-copy > header:first-child h2")).not.toBeNull();
  });

  it("the team section is gone (Q8)", () => {
    const { container } = renderReal("about", realAbout);
    expect(container.querySelector('[data-section="team"]')).toBeNull();
    expect(realAbout.sections.some((s) => s.type === "team")).toBe(false);
  });

  it("the Who we are slot is a generated desk picture (AI-11b): no person, not the firm's office", () => {
    type Split = { image: { file: string; ref: string; alt: string } };
    const split = realAbout.sections.find((s) => s.type === "split") as Split;
    expect(split.image).toEqual({
      file: "photos/accounting-desk-documents.webp",
      alt: "Financial reports, a calculator and a laptop on a desk",
      ref: "AI-11b",
    });
    expect(split.image.alt).not.toMatch(/Shafiq|team|staff|people|office/i);
  });
});

describe("Tax Services (real content, preview, with the service extras)", () => {
  it("every section in order, with Other services just before the FAQ", () => {
    const { container } = renderReal("services/tax", realTax, true);
    const order = [...container.querySelectorAll("section")].map(
      (el) => el.getAttribute("data-section") ?? el.getAttribute("data-extra"),
    );
    const content = realTax.sections.map((s) => s.type);
    const faq = content.indexOf("faq");
    expect(order).toEqual([...content.slice(0, faq), "related", ...content.slice(faq)]);
  });

  it("backgrounds still alternate with the extra row", () => {
    const { container } = renderReal("services/tax", realTax, true);
    const tones = [...container.querySelectorAll("section")].map((el) => /tone-(\w+)/.exec(el.className)?.[1]);
    for (let i = 2; i < tones.length; i++) expect(tones[i]).not.toBe(tones[i - 1]);
  });

  it("banner: breadcrumbs from the menu, the page itself current; credentials as text; no photo on phones", () => {
    const { container } = renderReal("services/tax", realTax, true);
    const banner = container.querySelector('[data-section="banner"]') as HTMLElement;
    const trail = within(banner).getByRole("navigation", { name: "Breadcrumb" });
    expect(within(trail).getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/");
    expect(within(trail).getByRole("link", { name: "Services" }).getAttribute("href")).toBe("/services");
    expect(within(trail).getByText("Tax Services").getAttribute("aria-current")).toBe("page");
    for (const credential of realSite.business.credentials) expect(within(banner).getByText(credential)).toBeTruthy();
    // Photo file missing (not required): the illustration, hidden on phones by CSS.
    expect(banner.querySelector(".banner-media.image-placeholder")).not.toBeNull();
  });

  it("other services: the four other service pages, not this one", () => {
    const { container } = renderReal("services/tax", realTax, true);
    const related = container.querySelector('[data-extra="related"]') as HTMLElement;
    expect(within(related).getByRole("heading", { level: 2 }).textContent).toBe("Other services");
    const hrefs = within(related).getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual([
      "/services/accounting-bookkeeping",
      "/services/payroll",
      "/services/irs-representation",
      "/services/business-formation-consulting",
    ]);
  });

  it("quotes are worries, not reviews: no names, no stars, each in <q>", () => {
    const { container } = renderReal("services/tax", realTax, true);
    const quotes = container.querySelector('[data-section="quotes"]') as HTMLElement;
    expect(quotes.querySelectorAll("q")).toHaveLength(realTax.sections[1].items!.length);
    expect(quotes.querySelector("figcaption, cite, .review-name")).toBeNull();
    expect(quotes.textContent).not.toMatch(/★|stars?/i);
  });

  it("checklist: every item, three columns on desktops for a long list; the pricing note is back (D17)", () => {
    const { container } = renderReal("services/tax", realTax, true);
    const list = container.querySelector('[data-section="checklist"] ul') as HTMLElement;
    expect(list.children).toHaveLength(12);
    expect(list.className).toContain("checklist-long");
    expect(container.querySelector('[data-section="pricing_note"]')?.textContent).toContain(
      "We discuss and agree on the pricing with each client individually.",
    );
    expect(container.querySelector("mark.todo")).toBeNull();
  });

  it("BreadcrumbList JSON-LD with absolute URLs", () => {
    const ctx = makeCtx("preview", realSite);
    const global = prepareGlobal(realSite, ctx).value;
    const data = breadcrumbJsonLd(global, serviceExtras(global, "services/tax").breadcrumbs!);
    expect(data.itemListElement.map((i) => i.item)).toEqual([
      "https://www.shafiqhasancpa.com",
      "https://www.shafiqhasancpa.com/services",
      "https://www.shafiqhasancpa.com/services/tax",
    ]);
    expect(data.itemListElement.map((i) => i.position)).toEqual([1, 2, 3]);
  });
});

describe("Services and Industries (real content, preview)", () => {
  it("Services: every section in order, banner with the button pair", () => {
    const { container } = renderReal("services", realServices);
    expect(types(container)).toEqual(realServices.sections.map((s) => s.type));
    const banner = container.querySelector('[data-section="banner"]') as HTMLElement;
    expect(banner.querySelectorAll(".btn")).toHaveLength(2);
  });

  it("Industries: every section in order; no highlights section (Q24), the 40+ heading (Q37)", () => {
    const { container } = renderReal("industries", realIndustries);
    expect(types(container)).toEqual(["banner", "icon_grid", "text"]);
    expect(container.querySelector('[data-section="highlights"]')).toBeNull();
    expect(within(container).getByRole("heading", { level: 2, name: "40+ industries" })).toBeTruthy();
    expect(container.querySelector("mark.todo")).toBeNull();
  });
});

describe("Phase 3b rules", () => {
  it("production: team and highlights with TODOs are left out; the others render without notes", () => {
    const { container } = renderPage(
      [
        { type: "banner", heading: "About" },
        { type: "team", heading: "Team", hide_if_todo: true, items: [{ name: TODO("name"), role: "CPA", text: "Hi." }] },
        { type: "quotes", heading: "Sound familiar?", items: ["One.", "Two."] },
        { type: "checklist", heading: "Included", items: ["A", "B", "C"] },
        { type: "highlights", heading: "Known well", hide_if_todo: true, items: [{ title: TODO("t"), text: "x" }] },
      ],
      "production",
    );
    expect(types(container)).toEqual(["banner", "quotes", "checklist"]);
    expect(container.querySelector(".review-note, mark.todo")).toBeNull();
  });

  it("banner without a button: no buttons at all (no lone Call button)", () => {
    const { container } = renderPage([{ type: "banner", heading: "Hi", text: "Line." }], "preview");
    expect(container.querySelector(".btn")).toBeNull();
  });

  it("banner photo: a <picture> whose only source is for wider screens; the <img> itself loads nothing", () => {
    const { container } = renderPage(
      [{ type: "banner", heading: "Hi", image: { file: "photos/b.jpg", alt: "Office", ref: "X" } }],
      "preview",
      ["photos/b.jpg"],
    );
    const source = container.querySelector("picture source") as HTMLSourceElement;
    expect(source.getAttribute("media")).toBe("(min-width: 761px)");
    expect(source.getAttribute("srcset")).toContain("/images/photos/b.jpg");
    const img = container.querySelector("picture img") as HTMLImageElement;
    expect(img.getAttribute("src")).toMatch(/^data:image\/gif;base64,/);
    expect(img.getAttribute("alt")).toBe("Office");
    expect(img.getAttribute("width")).toBe("1200");
    expect(img.getAttribute("height")).toBe("900");
  });

  it("an empty list is refused by the schema (a section never renders empty)", () => {
    for (const section of [
      { type: "quotes", heading: "H", items: [] },
      { type: "checklist", heading: "H", items: [] },
      { type: "team", heading: "H", items: [] },
      { type: "highlights", heading: "H", items: [] },
      { type: "profile", heading: "H", paragraphs: [], image: { file: "a.jpg", alt: "", ref: "" } },
    ]) {
      expect(PageSchema.safeParse(makePage([section as Section])).success, section.type).toBe(false);
    }
  });

  it("pricing note in the narrow column, with its heading as H2", () => {
    const { container } = renderPage([{ type: "pricing_note", heading: "Pricing", text: "Fixed fee." }], "preview");
    const box = container.querySelector(".pricing-box") as HTMLElement;
    expect(within(box).getByRole("heading", { level: 2, name: "Pricing" })).toBeTruthy();
    expect(screen.getByText("Fixed fee.")).toBeTruthy();
  });
});
