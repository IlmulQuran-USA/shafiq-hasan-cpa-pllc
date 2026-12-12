"use client";

/*
 * A client component with no state, for the reason in ./column-chart.tsx (the streamed
 * page and the admin's CSP). Admin pages only.
 */

export type Slice = {
  key: string;
  name: string;
  value: number;
  /** "45%", from the share of the total. */
  pct: string;
  /** Where a click goes (H): the Dashboard's recent leads, filtered. */
  href: string;
  /** The color class: adm-tone-cat-1 to -6, or adm-tone-cat-none. */
  tone: string;
};

const R = 47;
const C = 2 * Math.PI * R;
const GAP = 1.4; // about 2px between slices at the drawn size
const n = (v: number) => v.toLocaleString("en-US");

/**
 * A donut (DESIGN.md section 14): the total in its centre, a legend under it with each
 * slice's name, count and percent. The legend is the readable, clickable part (one link a
 * slice); the ring repeats it for the eye, so it is hidden from screen readers and its
 * slices are not tab stops (a click on one still works).
 */
export function DonutChart({
  slices,
  total,
  totalLabel,
  summary,
}: {
  slices: Slice[];
  total: number;
  totalLabel: string;
  summary: string;
}) {
  const sum = slices.reduce((s, x) => s + x.value, 0);
  const shown = slices.filter((s) => s.value > 0);
  // Each slice's length on the ring and where it starts (the sum of those before it).
  const lengths = shown.map((s) => (sum > 0 ? (s.value / sum) * C : 0));
  const starts = lengths.map((_, i) => lengths.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <div className="adm-donut-wrap">
      <div className="adm-donut">
        <svg viewBox="0 0 120 120" width="180" height="180" aria-hidden="true" focusable="false">
          <circle className="adm-donut-track" cx="60" cy="60" r={R} />
          <g transform="rotate(-90 60 60)">
            {shown.map((s, i) => {
              const dash = Math.max(lengths[i] - (shown.length > 1 ? GAP : 0), 0.5);
              return (
                <a key={s.key} href={s.href} tabIndex={-1} className={`adm-donut-slice ${s.tone}`}>
                  <circle
                    cx="60"
                    cy="60"
                    r={R}
                    strokeDasharray={`${dash.toFixed(2)} ${C.toFixed(2)}`}
                    strokeDashoffset={(-starts[i]).toFixed(2)}
                  />
                </a>
              );
            })}
          </g>
        </svg>
        <p className="adm-donut-centre" aria-hidden="true">
          <span className="adm-donut-total">{n(total)}</span>
          <span className="adm-donut-label">{totalLabel}</span>
        </p>
      </div>
      <ul className="adm-legend" aria-label={summary}>
        {slices.map((s) => (
          <li key={s.key}>
            <a href={s.href} className={`adm-legend-link ${s.tone}`}>
              <span className="adm-legend-mark" aria-hidden="true" />
              <span className="adm-legend-name">{s.name}</span> <span className="adm-legend-value">{n(s.value)}</span>{" "}
              <span className="adm-legend-pct">{s.pct}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
