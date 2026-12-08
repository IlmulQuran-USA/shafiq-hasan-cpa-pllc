import { describe, expect, it } from "vitest";
import { prepareGlobal } from "@/lib/content/rules";
import { accountingServiceJsonLd, serializeJsonLd } from "@/lib/site/json-ld";
import { isCurrent, pageHref } from "@/lib/site/routes";
import { buildSearchIndex, matchPages, normalize, type SearchEntry } from "@/lib/site/search";
import { makeCtx, makeSite } from "../content/fixtures";
import type { Site } from "@/lib/content/schema";

describe("routes", () => {
  it("maps page keys to URLs", () => {
    expect(pageHref("index")).toBe("/");
    expect(pageHref("about")).toBe("/about");
    expect(pageHref("services/tax")).toBe("/services/tax");
  });

  it("marks the current page, ignoring a trailing slash", () => {
    expect(isCurrent("/", "/")).toBe(true);
    expect(isCurrent("/about/", "/about")).toBe(true);
    expect(isCurrent("/about", "/contact")).toBe(false);
  });

  it("matches pages below a prefix only when asked, and only at a path boundary", () => {
    expect(isCurrent("/services/tax", "/services")).toBe(false);
    expect(isCurrent("/services/tax", "/services", true)).toBe(true);
    expect(isCurrent("/services-extra", "/services", true)).toBe(false);
    // Home never claims every page.
    expect(isCurrent("/about", "/", true)).toBe(false);
  });
});

describe("search index", () => {
  it("leaves out noindex pages and the firm name after ' | '", () => {
    const index = buildSearchIndex([
      { href: "/", title: "Dallas CPA | Test CPA", description: " Home page. ", noindex: false },
      { href: "/thank-you", title: "Thank you | Test CPA", description: "Sent.", noindex: true },
    ]);
    expect(index).toEqual([{ href: "/", title: "Dallas CPA", description: "Home page." }]);
  });
});

describe("matchPages", () => {
  const index: SearchEntry[] = [
    { href: "/a", title: "Accounting & Bookkeeping", description: "Monthly books and payroll support." },
    { href: "/b", title: "Payroll Services", description: "Payroll processing for small businesses." },
    { href: "/c", title: "Tax Services", description: "Returns for individuals and businesses." },
    { href: "/d", title: "Résumé tips", description: "Careers page." },
  ];
  const hrefs = (q: string) => matchPages(q, index).map((e) => e.href);

  it("returns nothing for an empty query", () => {
    expect(hrefs("")).toEqual([]);
    expect(hrefs("  ,. ")).toEqual([]);
  });

  it("requires every word", () => {
    expect(hrefs("payroll small")).toEqual(["/b"]);
    expect(hrefs("payroll zzz")).toEqual([]);
  });

  it("ranks title matches first, then keeps index order", () => {
    expect(hrefs("payroll")).toEqual(["/b", "/a"]);
    expect(hrefs("businesses")).toEqual(["/b", "/c"]);
  });

  it("ignores case and accents, and reads & as and", () => {
    expect(hrefs("RESUME")).toEqual(["/d"]);
    expect(hrefs("accounting and bookkeeping")).toEqual(["/a"]);
    expect(normalize("A&B")).toBe("a and b");
  });

  it("stops at the limit", () => {
    expect(matchPages("s", index, 2)).toHaveLength(2);
  });
});

describe("AccountingService JSON-LD", () => {
  const global = (patch?: (s: Site) => void) => {
    const site = makeSite(patch);
    return prepareGlobal(site, makeCtx("preview", site)).value;
  };

  it("takes every value from site.json", () => {
    const ld = accountingServiceJsonLd(global());
    expect(ld).toMatchObject({
      "@context": "https://schema.org",
      "@type": "AccountingService",
      name: "Test CPA PLLC",
      url: "https://www.example.com",
      telephone: "+15550100",
      faxNumber: "555-0101",
      email: "info@example.com",
      address: {
        "@type": "PostalAddress",
        streetAddress: "1 Main St",
        addressLocality: "Richardson",
        addressRegion: "TX",
        postalCode: "75080",
        addressCountry: "US",
      },
      openingHours: "Mo-Fr 09:00-17:00",
      areaServed: [
        { "@type": "State", name: "Texas" },
        { "@type": "State", name: "Florida" },
      ],
      founder: { "@type": "Person", name: "Test Owner", honorificSuffix: "CPA", jobTitle: "President" },
    });
  });

  it("has no honorificSuffix when the owner has none", () => {
    const ld = accountingServiceJsonLd(global((s) => (s.business.owner = "Test Owner")));
    expect(ld.founder).toEqual({ "@type": "Person", name: "Test Owner", jobTitle: "President" });
  });

  it("leaves out sameAs when there are no real profile URLs", () => {
    const ld = accountingServiceJsonLd(
      global((s) => {
        for (const k of Object.keys(s.links) as (keyof Site["links"])[]) {
          if (k !== "client_portal") s.links[k] = "NONE";
        }
      }),
    );
    expect(ld).not.toHaveProperty("sameAs");
  });

  it("serializes without any '<', so the script tag cannot be closed early", () => {
    const data = { name: "</script><script>alert(1)</script>" };
    const out = serializeJsonLd(data);
    expect(out).not.toContain("<");
    expect(JSON.parse(out)).toEqual(data);
  });
});
