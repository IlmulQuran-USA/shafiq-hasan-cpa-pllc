/*
 * Small sums for the admin's charts (DESIGN.md section 14). Pure, so the unit tests
 * cover them; the chart components only draw.
 */

/**
 * A y-axis of whole numbers: four equal steps from 0 to a round top at or above the
 * highest value. 39 → 0, 10, 20, 30, 40; 3 → 0, 1, 2, 3, 4; 0 → 0, 1, 2, 3, 4.
 */
export function niceScale(max: number, steps = 4) {
  const raw = Math.max(max, 1) / steps;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(
    1,
    [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw && Number.isInteger(s)) ?? 10 * power,
  );
  return { top: step * steps, ticks: Array.from({ length: steps + 1 }, (_, i) => i * step) };
}

/** A share as a whole percent: "45%", "<1%" for a small share that is not 0, "0%" for none. */
export function percent(value: number, total: number) {
  if (total <= 0 || value <= 0) return "0%";
  const p = (value / total) * 100;
  return p < 1 ? "<1%" : `${Math.round(p)}%`;
}

/** Which of n labels on an x-axis to show so that at most about seven do: every k-th, and the last. */
export function labelEvery(n: number, most = 7) {
  const k = Math.max(1, Math.ceil(n / most));
  return (i: number) => i % k === 0 || i === n - 1;
}
