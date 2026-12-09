// @vitest-environment jsdom
import { cleanup, render, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import real404 from "../../../content/pages/404.json";
import realServices from "../../../content/pages/services.json";
import realSiteJson from "../../../content/site.json";
import { PageSchema, SiteSchema, type PageKey, type Site } from "@/lib/content/schema";
import { prepareGlobal, preparePage, ContentError } from "@/lib/content/rules";
import type { PageExtras } from "@/components/sections/types";
import { makeCtx } from "../content/fixtures";

/*
 * Phase 3 follow-ups (owner decisions of 2026-12-09): links to Services and Contact
 * on the 404 page, and the credentials under the Services overview banner (F25).
 */

vi.mock("server-only", () => ({}));
vi.mock("next/link", () => ({
  default: ({ href, prefetch, ...props }: ComponentProps<"a"> & { href: string; prefetch?: boolean }) => (
    <a href={href} data-prefetch={prefetch === false ? "off" : "on"} {...props} />
  ),
}));

const { SectionRenderer } = await import("@/components/sections/section-renderer");
const { notFoundExtras } = await import("@/lib/site/not-found-extras");

afterEach(cleanup);

const realSite = SiteSchema.parse(realSiteJson);

function renderReal(key: PageKey, json: unknown, extras?: PageExtras, site: Site = realSite) {
  const ctx = makeCtx("preview", site);
  const page = preparePage(key, PageSchema.parse(json), ctx);
  const global = prepareGlobal(site, ctx).value;
  return render(<SectionRenderer sections={page.sections} site={global} mode="preview" extras={extras} idPrefix={`page-${key}`} />);
}

const banner = (container: HTMLElement) => container.querySelector('[data-section="banner"]') as HTMLElement;

describe("404: ways forward under the button", () => {
  it("links to Services and Contact with the menu's own labels, after the buttons", () => {
    const extras = notFoundExtras(prepareGlobal(realSite, makeCtx("preview", realSite)).value);
    const { container } = renderReal("404", real404, extras);
    const b = banner(container);
    const links = b.querySelectorAll(".banner-links a");
    expect([...links].map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Services", "/services"],
      ["Contact", "/contact"],
    ]);
    // Still one primary button; the links come after the buttons.
    expect(b.querySelectorAll(".btn-primary")).toHaveLength(1);
    const actions = b.querySelector(".hero-actions") as HTMLElement;
    const list = b.querySelector(".banner-links") as HTMLElement;
    expect(actions.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // No search box: the header has one.
    expect(b.querySelector("input, [role='search']")).toBeNull();
  });

  it("a page missing from the menu fails the build", () => {
    const site = { ...realSite, nav: realSite.nav.filter((item) => item.page !== "contact") };
    expect(() => notFoundExtras(prepareGlobal(site, makeCtx("preview", site)).value)).toThrow(ContentError);
  });

  it("no links on a banner without them", () => {
    const { container } = renderReal("services", realServices);
    expect(banner(container).querySelector(".banner-links")).toBeNull();
  });
});

describe("F25: credentials under the Services overview banner", () => {
  it("the Services page passes bannerCredentials, and the banner lists every credential as text", async () => {
    const ServicesPage = (await import("@/app/(site)/services/page")).default;
    const element = ServicesPage() as { props: { extras?: PageExtras } };
    expect(element.props.extras).toEqual({ bannerCredentials: true });

    const { container } = renderReal("services", realServices, { bannerCredentials: true });
    const list = banner(container).querySelector(".banner-credentials") as HTMLElement;
    for (const credential of realSite.business.credentials) expect(within(list).getByText(credential)).toBeTruthy();
  });
});

describe("Phase 3 critique fixes", () => {
  it("F1: the Free Consultation page passes bannerCredentials", async () => {
    const Page = (await import("@/app/(site)/free-consultation/page")).default;
    const element = Page() as { props: { extras?: PageExtras } };
    expect(element.props.extras?.bannerCredentials).toBe(true);
    expect(typeof element.props.extras?.contactForm).toBe("function");
  });

  it("F5: the firm's email and phone in text become mailto: and tel: links; the wording is unchanged", async () => {
    const { LinkedText } = await import("@/components/preview/linked-text");
    const site = prepareGlobal(realSite, makeCtx("preview", realSite)).value;
    const { email, phone, phone_link } = site.business;
    const sentence = `Questions about this policy: ${email} or ${phone}.`;
    const { container } = render(
      <p>
        <LinkedText text={sentence} site={site} />
      </p>,
    );
    expect(container.textContent).toBe(sentence);
    const links = [...container.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")]);
    expect(links).toEqual([
      [email, `mailto:${email}`],
      [phone, `tel:${phone_link}`],
    ]);
  });

  it("F5: text without the email or phone renders unchanged, TODO markers included", async () => {
    const { LinkedText } = await import("@/components/preview/linked-text");
    const site = prepareGlobal(realSite, makeCtx("preview", realSite)).value;
    const { container } = render(<LinkedText text="Openings: {{TODO: list}}" site={site} />);
    expect(container.querySelector("a")).toBeNull();
    expect(container.querySelector("mark.todo")?.textContent).toBe("[list]");
  });

  it("F10: a text block that is not centred starts at the left edge (narrow-start)", () => {
    const { container } = renderReal("services", realServices);
    const blocks = [...container.querySelectorAll('[data-section="text"] .narrow')];
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) {
      expect(block.classList.contains("text-center") !== block.classList.contains("narrow-start")).toBe(true);
    }
  });
});
