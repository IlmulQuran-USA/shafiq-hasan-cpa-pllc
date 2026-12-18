import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { MAP_HEIGHT, MAP_SHAPES, MAP_WIDTH } = await import("@/lib/admin/world-map");

/** The rings of a path written by scripts/world-map.mjs: "M x y l dx dy dx dy … z", repeated. */
function ringsOf(d: string) {
  return d
    .split("M")
    .filter(Boolean)
    .map((part) => {
      const n = (part.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
      const pts: [number, number][] = [[n[0], n[1]]];
      for (let i = 2; i + 1 < n.length; i += 2) {
        const [x, y] = pts[pts.length - 1];
        pts.push([x + n[i], y + n[i + 1]]);
      }
      return pts;
    });
}

const area = (pts: [number, number][]) =>
  Math.abs(pts.reduce((s, [x, y], i) => s + x * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * y, 0)) / 2;

describe("the world map's data (scripts/world-map.mjs)", () => {
  it("names each country code once (one React key, one keyboard stop)", () => {
    const codes = MAP_SHAPES.map(([c]) => c).filter((c): c is string => c !== null);
    const twice = codes.filter((c, i) => codes.indexOf(c) !== i);
    expect(twice).toEqual([]);
    for (const c of codes) expect(c).toMatch(/^[A-Z]{2}$/);
  });

  it("has no shape of zero size: every ring of every shape has an area", () => {
    const empty = MAP_SHAPES.flatMap(([c, d]) =>
      ringsOf(d)
        .filter((r) => r.length < 3 || area(r) === 0)
        .map(() => `${c ?? "(no code)"}: ${d.slice(0, 40)}`),
    );
    expect(empty).toEqual([]);
  });

  it("draws every shape and its tooltip point inside the map", () => {
    for (const [c, d, x, y] of MAP_SHAPES) {
      for (const r of ringsOf(d))
        for (const [px, py] of r) {
          expect(px, `${c}`).toBeGreaterThanOrEqual(-1);
          expect(px, `${c}`).toBeLessThanOrEqual(MAP_WIDTH + 1);
          expect(py, `${c}`).toBeGreaterThanOrEqual(-1);
          expect(py, `${c}`).toBeLessThanOrEqual(MAP_HEIGHT + 1);
        }
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(MAP_WIDTH);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(MAP_HEIGHT);
    }
  });
});
