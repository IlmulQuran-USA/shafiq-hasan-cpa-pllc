import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The owner's decision of 2026-12-19 (docs/01-PROJECT.md, docs/runbooks/visit-counter-on.md):
 * the visit counter is on (live since 2026-12-17) and must not be turned off by accident.
 *
 * This test reads the committed file itself. A test or CI job that needs the counter off
 * for one case sets that in its own fixture or environment (for example
 * tests/unit/content/fixtures.ts, or counterOn("off")), never by changing this file.
 */
describe("the visit counter stays on (the owner's decision, 2026-12-19)", () => {
  it('content/site.json has analytics.visit_counter "on"', () => {
    const site = JSON.parse(readFileSync(path.join(process.cwd(), "content/site.json"), "utf8"));
    expect(
      site.analytics?.visit_counter,
      'content/site.json analytics.visit_counter must stay "on". Turning the visit counter off needs ' +
        "the owner's decision first (docs/01-PROJECT.md, 2026-12-19); then change this test in the same " +
        "pull request. A test that needs it off sets that in its own fixture or environment.",
    ).toBe("on");
  });
});
