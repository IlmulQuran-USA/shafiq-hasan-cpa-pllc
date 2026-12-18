import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

/*
 * The header (owner, 2026-12-17; DESIGN.md §2 and §5):
 * - the header logo is the firm's file with its 6px empty margin trimmed: 1009×256, every
 *   other pixel unchanged, so the logo is exactly as tall as its box; the original stays for
 *   the admin logo;
 * - the header's inner height is 64px on phones and 80px from the tablet breakpoint, its 1px
 *   border added under it, and the mobile menu's top row is built the same way.
 * The measured sizes in the browser: tests/e2e/header.spec.ts.
 */

const root = process.cwd();
const brand = (file: string) => join(root, "public/images/brand", file);
const OLD = brand("shafiq-hasan-cpa-logo.png");
const TRIMMED = brand("shafiq-hasan-cpa-logo-v2.png");
const css = readFileSync(join(root, "src/app/globals.css"), "utf8");

async function pixels(file: string) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

describe("the trimmed header logo", () => {
  it("is 1009×256 and every pixel equals the original's at (6, 6)", async () => {
    const old = await pixels(OLD);
    const trimmed = await pixels(TRIMMED);
    expect([old.width, old.height]).toEqual([1021, 268]);
    expect([trimmed.width, trimmed.height, trimmed.channels]).toEqual([1009, 256, 4]);
    let differing = 0;
    for (let y = 0; y < trimmed.height; y++)
      for (let x = 0; x < trimmed.width; x++)
        for (let c = 0; c < 4; c++)
          if (trimmed.data[(y * trimmed.width + x) * 4 + c] !== old.data[((y + 6) * old.width + (x + 6)) * 4 + c]) differing++;
    expect(differing).toBe(0);
  });

  it("only empty pixels were cut: the original's 6px margin is fully transparent", async () => {
    const old = await pixels(OLD);
    let opaque = 0;
    for (let y = 0; y < old.height; y++)
      for (let x = 0; x < old.width; x++) {
        const inside = x >= 6 && x < old.width - 6 && y >= 6 && y < old.height - 6;
        if (!inside && old.data[(y * old.width + x) * 4 + 3] !== 0) opaque++;
      }
    expect(opaque).toBe(0);
  });

  it("has no empty edge left: each of its four edges has a visible pixel", async () => {
    const t = await pixels(TRIMMED);
    const alpha = (x: number, y: number) => t.data[(y * t.width + x) * 4 + 3];
    const row = (y: number) => Array.from({ length: t.width }, (_, x) => alpha(x, y)).some((a) => a > 0);
    const col = (x: number) => Array.from({ length: t.height }, (_, y) => alpha(x, y)).some((a) => a > 0);
    expect([row(0), row(t.height - 1), col(0), col(t.width - 1)]).toEqual([true, true, true, true]);
  });

  it("the admin draws the trimmed file too (one logo size everywhere, 2026-12-18); the original stays in place", () => {
    // No code uses the original any more; it stays in public/ (images are cached for 31 days,
    // and deleting it is a separate decision).
    expect(existsSync(OLD)).toBe(true);
    const admin = readFileSync(join(root, "src/components/admin/logo.tsx"), "utf8");
    expect(admin).toContain('"/images/brand/shafiq-hasan-cpa-logo-v2.png"');
    expect(admin).not.toContain('"/images/brand/shafiq-hasan-cpa-logo.png"');
  });
});

describe("the header's height", () => {
  it("is 64px inside on phones and 80px from the tablet breakpoint", () => {
    const base = css.match(/:root\s*\{[^}]*?--header-h:\s*([^;]+);/);
    expect(base?.[1]).toBe("64px");
    const tablet = css.match(/@media \(min-width: 761px\) \{\s*:root \{([^}]*)\}/);
    expect(tablet?.[1]).toMatch(/--header-h:\s*80px;/);
    expect(tablet?.[1]).toMatch(/--logo-h:\s*48px;/);
  });

  it("adds its 1px border under the inner height, and the menu's top row does the same", () => {
    const header = css.match(/\.site-header \{([^}]*)\}/)?.[1] ?? "";
    expect(header).toMatch(/height:\s*calc\(var\(--header-h\) \+ 1px\);/);
    expect(header).toMatch(/border-bottom:\s*1px solid/);
    const menu = readFileSync(join(root, "src/components/layout/mobile-menu.tsx"), "utf8");
    expect(menu).toContain("h-[calc(var(--header-h)+1px)]");
    expect(menu).toContain("border-b");
  });
});
