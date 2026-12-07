import { describe, expect, it } from "vitest";
import { auditContent, exitCodeFor, formatReports } from "@/lib/content/audit";
import type { Content } from "@/lib/content/parse";
import { PAGE_KEYS, type Page, type PageKey } from "@/lib/content/schema";
import type { Site } from "@/lib/content/schema";
import { TODO, makePage, makeSite } from "./fixtures";

/** Every page a plain banner; `patch` adds what a test needs. */
function makeContent(
  pages: Partial<Record<PageKey, Page>> = {},
  site: Site = makeSite(),
): Content {
  const all = Object.fromEntries(
    PAGE_KEYS.map((k) => [k, pages[k] ?? makePage([{ type: "banner", heading: k }])]),
  ) as Record<PageKey, Page>;
  return { site, pages: all };
}

const none = () => false;

describe("the gate", () => {
  it("passes in both modes when everything is filled in", () => {
    const result = auditContent(makeContent(), none);
    expect(result.findings).toEqual([]);
    expect(exitCodeFor("preview", result)).toBe(0);
    expect(exitCodeFor("production", result)).toBe(0);
  });

  it("preview always exits 0, even with blockers", () => {
    const content = makeContent({ index: makePage([{ type: "banner", heading: TODO("heading") }]) });
    expect(exitCodeFor("preview", auditContent(content, none))).toBe(0);
  });

  it.each<[string, Content]>([
    ["a rendered TODO", makeContent({ about: makePage([{ type: "banner", heading: TODO("heading") }]) })],
    [
      "an unreviewed review section",
      makeContent({ privacy: makePage([{ type: "prose", review: "Legal", blocks: [["p", "Text"]] }]) }),
    ],
    [
      "a missing required image",
      makeContent({
        about: makePage([
          { type: "profile", heading: "Me", paragraphs: ["Bio"], image: { file: "photos/me.jpg", alt: "Me", ref: "R", required: true } },
        ]),
      }),
    ],
    ["a TODO in site.domain", makeContent({}, makeSite((s) => void (s.site.domain = TODO("domain"))))],
    ["a TODO in forms.notify_email", makeContent({}, makeSite((s) => void (s.forms.notify_email = TODO("email"))))],
  ])("production exits 1 on %s", (_, content) => {
    const result = auditContent(content, none);
    expect(result.blocking.length).toBeGreaterThan(0);
    expect(exitCodeFor("production", result)).toBe(1);
  });

  it.each<[string, Content]>([
    [
      "a hidden hide_if_todo section",
      makeContent({
        index: makePage([{ type: "reviews", heading: "R", hide_if_todo: true, items: [{ quote: TODO("q"), name: "A", detail: "B" }] }]),
      }),
    ],
    [
      "an optional item with a TODO",
      makeContent({ index: makePage([{ type: "stats", items: [{ value: TODO("n"), label: "Clients", optional: true }] }]) }),
    ],
    ["a TODO in a title", makeContent({ career: makePage([{ type: "banner", heading: "Careers" }], { title: TODO("title") }) })],
    [
      "a missing optional image",
      makeContent({ index: makePage([{ type: "banner", heading: "Hi", image: { file: "photos/x.jpg", alt: "X", ref: "R" } }]) }),
    ],
    ["a reviewed section", makeContent({ privacy: makePage([{ type: "prose", review: "Legal", reviewed: true, blocks: [["p", "T"]] }]) })],
    ["a TODO social link", makeContent({}, makeSite((s) => void (s.links.facebook = TODO("facebook"))))],
  ])("production still passes with %s", (_, content) => {
    expect(exitCodeFor("production", auditContent(content, none))).toBe(0);
  });

  it("writes the three lists", () => {
    const content = makeContent({
      about: makePage(
        [
          { type: "banner", heading: TODO("Short bio") },
          { type: "split", heading: "Who", paragraphs: ["P"], review: "Advisory claims", image: { file: "photos/me.jpg", alt: "Me", ref: "REAL-01", required: true } },
        ],
      ),
    });
    const reports = formatReports(auditContent(content, none).findings);
    expect(reports.todo).toContain("| 1 | Short bio | banner | **yes** |");
    expect(reports.review).toContain('| about | split "Who" | Advisory claims | **yes** |');
    expect(reports.image).toContain("| about | photos/me.jpg | REAL-01 | YES | Me | **yes** |");
  });
});
