import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseContent } from "@/lib/content/parse";
import { registry, type RawContent } from "@/lib/content/registry";
import { ContentError } from "@/lib/content/rules";
import { PAGE_KEYS, PageSchema, SERVICE_SLUGS } from "@/lib/content/schema";

const clone = (): RawContent => structuredClone(registry);

describe("the real content files", () => {
  it("all match their schemas and cross-checks", () => {
    expect(() => parseContent(registry)).not.toThrow();
  });

  it("are all registered", () => {
    const dir = path.join(process.cwd(), "content", "pages");
    const files = readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith(".json"))
      .map((d) => path.relative(dir, path.join(d.parentPath, d.name)).split(path.sep).join("/").replace(/\.json$/, ""))
      .sort();
    expect(files).toEqual([...PAGE_KEYS].sort());
  });

  it("include all five service pages", () => {
    for (const slug of SERVICE_SLUGS) expect(PAGE_KEYS).toContain(`services/${slug}`);
  });

  it("mark as reviewed exactly the sections the firm approved in writing, and no other", () => {
    // The firm's answers of 2026-12-13 (question numbers: docs/handoff/04-Content-Review-Checklist.md).
    // Add a line here only together with the firm's written approval of that section.
    const APPROVED = [
      "index: text Accounting and tax services you can trust", // Q31
      "index: split Counting is our passion", // Q32
      "index: features Why choose us", // Q35
      "index: states Serving clients across the U.S.", // Q40
      "contact: states Areas we serve", // Q40
      "disclaimer: prose", // Q42
      // 2026-12-16: the owner reports that the firm's review of the whole site is complete and
      // every text stays as it is. This covers the five sections that were still waiting,
      // the Privacy Policy with its "Third-party services" paragraph (D40) included.
      "index: steps How it works",
      "index: faq Frequently asked questions",
      "about: split Who we are",
      "services: text One firm for your accounting and tax needs",
      "privacy: prose",
      ...SERVICE_SLUGS.flatMap((slug) => [
        `services/${slug}: checklist What's included`, // Q31
        `services/${slug}: faq Questions`, // Q41
      ]),
    ].sort();
    const { pages } = parseContent(registry);
    const reviewed = PAGE_KEYS.flatMap((k) =>
      pages[k].sections
        .filter((s) => s.reviewed === true)
        .map((s) => `${k}: ${s.type}${"heading" in s && s.heading ? ` ${s.heading}` : ""}`),
    ).sort();
    expect(reviewed).toEqual(APPROVED);
  });
});

describe("the schema rejects", () => {
  it("a mistyped key", () => {
    const raw = clone();
    (raw.pages.index as { sections: Record<string, unknown>[] }).sections[0].heding = "typo";
    expect(() => parseContent(raw)).toThrow(ContentError);
  });

  it("an unknown section type", () => {
    const result = PageSchema.safeParse({ title: "t", description: "d", sections: [{ type: "slider" }] });
    expect(result.success).toBe(false);
  });

  it("a link to a page that does not exist", () => {
    const raw = clone();
    (raw.pages["404"] as { sections: { button: { page: string } }[] }).sections[0].button.page = "no-such-page";
    expect(() => parseContent(raw)).toThrow(/404\.json/);
  });

  it("reviewed: false (only `true` is a valid approval)", () => {
    const result = PageSchema.safeParse({
      title: "t",
      description: "d",
      sections: [{ type: "faq", heading: "h", items: [], review: "x", reviewed: false }],
    });
    expect(result.success).toBe(false);
  });

  it("an industry in icon_grid.only that is not in site.json", () => {
    const raw = clone();
    const grid = (raw.pages.index as { sections: { type: string; only?: string[] }[] }).sections.find(
      (s) => s.type === "icon_grid",
    )!;
    grid.only = ["Space Mining"];
    expect(() => parseContent(raw)).toThrow(/Space Mining/);
  });

  it("an unknown variable", () => {
    const raw = clone();
    (raw.pages.career as { sections: { heading: string }[] }).sections[0].heading = "{{business.nope}}";
    expect(() => parseContent(raw)).toThrow(/Unknown variable/);
  });
});
