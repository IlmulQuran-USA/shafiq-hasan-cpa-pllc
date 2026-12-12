import { describe, expect, it } from "vitest";
import { isEntry, SOURCES, sourceOf } from "@/lib/visits/source";

/* The source categories and the first page of a visit, worked out in the browser (docs/admin-v2-plan.md G2). */

const SITE = "https://www.shafiqhasancpa.com";

describe("sourceOf: only a category, never the address", () => {
  it.each([
    ["", "direct"],
    [`${SITE}/about`, "direct"],
    ["https://www.google.com/", "google"],
    ["https://www.google.co.uk/search?q=cpa", "google"],
    ["android-app://com.google.android.googlequicksearchbox/", "google"],
    ["https://www.bing.com/", "bing"],
    ["https://duckduckgo.com/", "duckduckgo"],
    ["https://search.yahoo.com/", "yahoo"],
    ["https://mail.yahoo.com/d/folders/1", "email"],
    ["https://mail.google.com/", "email"],
    ["https://outlook.live.com/", "email"],
    ["android-app://com.google.android.gm/", "email"],
    ["https://l.facebook.com/", "facebook"],
    ["https://m.facebook.com/", "facebook"],
    ["https://l.instagram.com/", "instagram"],
    ["https://www.linkedin.com/", "linkedin"],
    ["https://lnkd.in/abc", "linkedin"],
    ["https://t.co/xyz", "x"],
    ["https://x.com/", "x"],
    ["https://twitter.com/", "x"],
    ["https://www.youtube.com/", "youtube"],
    ["https://youtu.be/abc", "youtube"],
    ["https://notgoogle.com/", "other-site"],
    ["https://google.evil.example/", "other-site"],
    ["https://www.yelp.com/biz/shafiq-hasan-cpa", "other-site"],
    ["not a url", "other-site"],
  ])("%s → %s", (referrer, source) => {
    expect(sourceOf(referrer, SITE)).toBe(source);
  });

  it("every category it can return is one the server and the database accept", () => {
    expect(SOURCES).toHaveLength(12);
    expect(new Set(SOURCES).size).toBe(12);
  });
});

describe("isEntry: the first page of a visit, without storing anything", () => {
  it.each([
    ["navigate", "", true],
    ["navigate", "https://www.google.com/", true],
    ["prerender", "https://www.bing.com/", true],
    ["navigate", `${SITE}/contact`, false],
    ["reload", "", false],
    ["reload", "https://www.google.com/", false],
    ["back_forward", "https://www.google.com/", false],
    [undefined, "", false],
  ] as const)("%s from %j → %s", (type, referrer, entry) => {
    expect(isEntry(type, referrer, SITE)).toBe(entry);
  });
});
