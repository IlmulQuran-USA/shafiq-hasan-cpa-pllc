"use client";

/*
 * A client component with no state, for the reason in ./column-chart.tsx (the streamed
 * page and the admin's CSP). Admin pages only.
 */

/**
 * A number tile's sparkline (DESIGN.md section 14): the values over the range as one 2px
 * line in the tile's color, no axis. It repeats the tile's number for the eye, so it is
 * hidden from screen readers (the table under "Leads over time" holds the same days).
 */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const W = 120;
  const H = 32;
  const max = Math.max(1, ...values);
  const x = (i: number) => ((i / (values.length - 1)) * W).toFixed(1);
  const y = (v: number) => (H - 2 - (v / max) * (H - 4)).toFixed(1);
  return (
    <svg
      className="adm-spark"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      width="100%"
      height={H}
      aria-hidden="true"
      focusable="false"
    >
      <path d={`M${values.map((v, i) => `${x(i)},${y(v)}`).join(" L")}`} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
