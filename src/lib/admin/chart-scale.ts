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

/**
 * Which of n labels on an x-axis to show so that at most about `most` do: every k-th and
 * the last. A label too close to the last one is left out, so the two never overlap: less
 * than three quarters of a step before it, or on a narrow chart (most <= 4, a phone) less
 * than a whole step. The last label ends at the chart's right edge, and on a phone a step is
 * only about two labels wide: 90 days ending Dec 18 put "Nov 28" against "Dec 18" at 375px.
 */
export function labelEvery(n: number, most = 7) {
  const k = Math.max(1, Math.ceil(n / most));
  const room = most <= 4 ? k : Math.ceil(k * 0.75);
  return (i: number) => i === n - 1 || (i % k === 0 && n - 1 - i >= room);
}

/**
 * Which x-axis labels a chart of `count` points shows: about seven on a wide chart, about
 * four on a narrow one (under 480px, a container query in admin.css), so they never overlap.
 */
export function ticksShown(count: number) {
  const wide = labelEvery(count, 7);
  const narrow = labelEvery(count, 4);
  return (i: number) => ({ wide: wide(i), narrow: narrow(i), any: wide(i) || narrow(i) });
}

/** The class of a shown x-axis label: on both widths, the wide chart only, or the narrow one only. */
export function tickClass(wide: boolean, narrow: boolean) {
  return `adm-chart-tick${wide && narrow ? "" : wide ? " adm-tick-wide" : " adm-tick-narrow"}`;
}
