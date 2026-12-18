import { describe, expect, it } from "vitest";
import { labelEvery, niceScale, percent } from "@/lib/admin/chart-scale";
import { categoryTone, countChange, hoursChange } from "@/lib/admin/dashboard";

/* The Dashboard's small sums (DESIGN.md section 14): axis ticks, shares, changes, colors. */

describe("niceScale: whole-number ticks from 0 to a round top", () => {
  it.each([
    [0, 4, [0, 1, 2, 3, 4]],
    [1, 4, [0, 1, 2, 3, 4]],
    [3, 4, [0, 1, 2, 3, 4]],
    [5, 8, [0, 2, 4, 6, 8]],
    [9, 20, [0, 5, 10, 15, 20]],
    [39, 40, [0, 10, 20, 30, 40]],
    [41, 80, [0, 20, 40, 60, 80]],
    [230, 400, [0, 100, 200, 300, 400]],
  ])("highest %i: top %i", (max, top, ticks) => {
    const s = niceScale(max);
    expect(s.top).toBe(top);
    expect(s.ticks).toEqual(ticks);
    expect(s.top).toBeGreaterThanOrEqual(max);
    for (const t of s.ticks) expect(Number.isInteger(t)).toBe(true);
  });
});

describe("percent", () => {
  it("rounds to a whole percent; a small share that is not 0 is <1%", () => {
    expect(percent(9, 20)).toBe("45%");
    expect(percent(1, 3)).toBe("33%");
    expect(percent(1, 400)).toBe("<1%");
    expect(percent(0, 10)).toBe("0%");
    expect(percent(5, 0)).toBe("0%");
    expect(percent(10, 10)).toBe("100%");
  });
});

describe("labelEvery: at most about seven axis labels, the last always", () => {
  it("shows every label of a short axis", () => {
    const show = labelEvery(7);
    expect([0, 1, 2, 3, 4, 5, 6].every(show)).toBe(true);
  });
  it("thins a long axis and keeps its last label", () => {
    const show = labelEvery(31);
    const shown = Array.from({ length: 31 }, (_, i) => i).filter(show);
    expect(shown.length).toBeLessThanOrEqual(9);
    expect(shown[0]).toBe(0);
    expect(shown.at(-1)).toBe(30);
  });
  it("leaves out a label too close to the last one", () => {
    // 30 days on a phone: every 8th (0, 8, 16, 24) and the last (29); 24 is 5 before it.
    const shown = Array.from({ length: 30 }, (_, i) => i).filter(labelEvery(30, 4));
    expect(shown).toEqual([0, 8, 16, 29]);
  });
  it("keeps a label far enough from the last one", () => {
    const shown = Array.from({ length: 30 }, (_, i) => i).filter(labelEvery(30, 7));
    expect(shown).toEqual([0, 5, 10, 15, 20, 25, 29]);
    expect(Array.from({ length: 13 }, (_, i) => i).filter(labelEvery(13, 4))).toEqual([0, 4, 8, 12]);
  });
  it("on a phone, keeps a whole step before the last label (90 and 365 days)", () => {
    // 91 days: every 23rd; 69 is 21 before the last (90), less than a step, so it goes.
    expect(Array.from({ length: 91 }, (_, i) => i).filter(labelEvery(91, 4))).toEqual([0, 23, 46, 90]);
    expect(Array.from({ length: 90 }, (_, i) => i).filter(labelEvery(90, 4))).toEqual([0, 23, 46, 89]);
    expect(Array.from({ length: 12 }, (_, i) => i).filter(labelEvery(12, 4))).toEqual([0, 3, 6, 11]);
  });
  it("shows the axis's every label when there are few, on a phone too", () => {
    expect(Array.from({ length: 4 }, (_, i) => i).filter(labelEvery(4, 4))).toEqual([0, 1, 2, 3]);
  });
});

describe("changes against last week", () => {
  it("counts: up, down or the same, with the size", () => {
    expect(countChange(5, 2)).toEqual({ dir: "up", n: 3 });
    expect(countChange(2, 5)).toEqual({ dir: "down", n: 3 });
    expect(countChange(4, 4)).toEqual({ dir: "same", n: 0 });
  });
  it("time to first contact: fewer hours is down (faster); nothing to compare is null", () => {
    expect(hoursChange(2, 5)).toEqual({ dir: "down", n: 3 });
    expect(hoursChange(6.5, 4)).toEqual({ dir: "up", n: 2.5 });
    expect(hoursChange(3.02, 3.01)?.dir).toBe("same");
    expect(hoursChange(null, 4)).toBeNull();
    expect(hoursChange(4, null)).toBeNull();
  });
});

describe("categoryTone: the color follows the option, never its rank", () => {
  const options = ["A", "B", "C", "D", "E", "F"];
  it("gives each option of the firm's list its own place in the palette", () => {
    expect(options.map((o) => categoryTone(o, options))).toEqual([
      "adm-tone-cat-1",
      "adm-tone-cat-2",
      "adm-tone-cat-3",
      "adm-tone-cat-4",
      "adm-tone-cat-5",
      "adm-tone-cat-6",
    ]);
  });
  it("gives 'Not given' and an answer outside the list the neutral", () => {
    expect(categoryTone(null, options)).toBe("adm-tone-cat-none");
    expect(categoryTone("Tax Preparation", options)).toBe("adm-tone-cat-none");
  });
});
