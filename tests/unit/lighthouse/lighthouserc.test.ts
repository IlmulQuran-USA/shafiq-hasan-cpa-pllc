import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/*
 * The Lighthouse budget (docs/00-PERFORMANCE.md §4) as lighthouserc.json asserts it.
 * This test fails when a limit is loosened, an assertion is dropped or downgraded from
 * "error", a route escapes the assertions, the runs are cut, or the throttling changes.
 * Tightening a limit passes. The numbers below are the budget: never raise them here to
 * make a page pass (CLAUDE.md §0: fix the cause).
 */

type Options = { minScore?: number; maxNumericValue?: number; aggregationMethod?: string };
type Assertion = [string, Options];
interface Rc {
  ci: {
    collect: { url: string[]; numberOfRuns: number; settings: Record<string, unknown> };
    assert: { assertMatrix: { matchingUrlPattern: string; assertions: Record<string, Assertion> }[] } & Record<
      string,
      unknown
    >;
  };
}

const rc = JSON.parse(readFileSync("lighthouserc.json", "utf8")) as Rc;
const matrix = rc.ci.assert.assertMatrix;

const MIN_SCORE = {
  "categories:performance": 0.95,
  "categories:accessibility": 0.95,
  "categories:best-practices": 0.95,
};
const MAX_VALUE = { "largest-contentful-paint": 2000, "cumulative-layout-shift": 0.05, "total-blocking-time": 150 };
/** Every page except the 404 page also needs SEO 95. */
const PAGE = { ...MIN_SCORE, "categories:seo": 0.95 };
/** The 404 page: every SEO audit but http-status-code, which must fail on a real 404 (§5). */
const NOT_FOUND = {
  ...MIN_SCORE,
  "document-title": 1,
  "meta-description": 1,
  "link-text": 1,
  "crawlable-anchors": 1,
  "robots-txt": 1,
  "image-alt": 1,
  hreflang: 1,
  canonical: 1,
};

const entryFor = (url: string) => matrix.filter((m) => new RegExp(m.matchingUrlPattern).test(url));

function expectBudget(assertions: Record<string, Assertion>, minScores: Record<string, number>, where: string) {
  for (const [id, limit] of Object.entries(minScores)) {
    const a = assertions[id];
    expect(a, `${where}: ${id} is asserted`).toBeDefined();
    expect(a[0], `${where}: ${id} level`).toBe("error");
    expect(a[1].minScore, `${where}: ${id} minScore`).toBeGreaterThanOrEqual(limit);
  }
  for (const [id, limit] of Object.entries(MAX_VALUE)) {
    const a = assertions[id];
    expect(a, `${where}: ${id} is asserted`).toBeDefined();
    expect(a[0], `${where}: ${id} level`).toBe("error");
    expect(a[1].maxNumericValue, `${where}: ${id} maxNumericValue`).toBeLessThanOrEqual(limit);
  }
}

describe("lighthouserc.json: the performance budget is not loosened", () => {
  it("every route is asserted by exactly one entry, the 404 page by its own", () => {
    for (const url of rc.ci.collect.url) {
      expect(entryFor(url), url).toHaveLength(1);
    }
    const notFound = rc.ci.collect.url.filter((u) => u.endsWith("/no-such-page"));
    expect(notFound).toHaveLength(1);
    expect(entryFor(notFound[0])[0]).toBe(matrix[1]);
    expect(matrix).toHaveLength(2);
    // Nothing beside the matrix (a preset or a second list could switch assertions off).
    expect(Object.keys(rc.ci.assert)).toEqual(["assertMatrix"]);
  });

  it("pages: Performance, Accessibility, Best Practices and SEO 95; LCP 2.0 s, CLS 0.05, TBT 150 ms", () => {
    expectBudget(matrix[0].assertions, PAGE, "pages");
  });

  it("the 404 page: the same budget, and every SEO audit but the status code", () => {
    expectBudget(matrix[1].assertions, NOT_FOUND, "404");
  });

  it("every assertion is an error, on the median of the runs", () => {
    for (const entry of matrix) {
      for (const [id, [level, options]] of Object.entries(entry.assertions)) {
        expect(level, id).toBe("error");
        // "median": the middle value of the runs (docs/00-PERFORMANCE.md §5). Not "optimistic"
        // (the best run) and not "median-run" (one run picked by FCP and TTI, see §5).
        expect(options.aggregationMethod, id).toBe("median");
      }
    }
  });

  it("3 runs or more, mobile, Lighthouse's own throttling, only is-crawlable skipped", () => {
    expect(rc.ci.collect.numberOfRuns).toBeGreaterThanOrEqual(3);
    const { settings } = rc.ci.collect;
    expect(settings.formFactor).toBe("mobile");
    expect(settings.skipAudits).toEqual(["is-crawlable"]);
    // No throttling, screen or preset override: those would change what the numbers mean.
    expect(Object.keys(settings).sort()).toEqual(["formFactor", "ignoreStatusCode", "skipAudits"]);
  });
});
