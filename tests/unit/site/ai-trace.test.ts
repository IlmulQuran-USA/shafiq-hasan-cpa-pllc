import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { AI_TRACE_WORDS, findTrace, imageMetadata, searchable } from "../../../scripts/ai-trace-lib.mjs";

/*
 * The search behind "no trace of AI tools on the site" (scripts/ai-trace.mjs and
 * tests/e2e/no-ai-trace.spec.ts). Every image in public/ has no metadata at all today, so
 * these tests prove the reader finds a tool's name where image editors put it.
 */
const pixel = () => sharp({ create: { width: 4, height: 4, channels: 3, background: "#005ca1" } });
const exif = { IFD0: { Software: "ChatGPT image tool", ImageDescription: "Generated with Midjourney" } };

describe("the words", () => {
  it("finds every word in any case, and nothing in ordinary text", () => {
    for (const word of AI_TRACE_WORDS) expect(findTrace(`a ${word.toUpperCase()} b`).length, word).toBe(1);
    expect(findTrace("Tax preparation, payroll and IRS representation in Richardson, Texas.")).toEqual([]);
  });
});

describe("image metadata", () => {
  it("PNG: the EXIF and text chunks", async () => {
    const png = await pixel().png().withExif(exif).toBuffer();
    expect(findTrace(imageMetadata(png)).map((h) => h.word.toLowerCase())).toEqual(
      expect.arrayContaining(["chatgpt", "generated with", "midjourney"]),
    );
  });
  it("JPEG: the EXIF segment", async () => {
    const jpg = await pixel().jpeg().withExif(exif).toBuffer();
    expect(findTrace(imageMetadata(jpg)).length).toBeGreaterThanOrEqual(3);
  });
  it("WebP: the EXIF chunk", async () => {
    const webp = await pixel().webp().withExif(exif).toBuffer();
    expect(findTrace(imageMetadata(webp)).length).toBeGreaterThanOrEqual(3);
  });
  it("an image without metadata gives nothing; its pixels are never searched", async () => {
    const png = await pixel().png().toBuffer();
    expect(findTrace(imageMetadata(png))).toEqual([]);
  });
  it("fonts are not searched; text files in full", () => {
    expect(searchable("a.woff2", Buffer.from("claude"))).toBeNull();
    expect(searchable("a.js", Buffer.from("x='Claude'"))).toBe("x='Claude'");
  });
});
