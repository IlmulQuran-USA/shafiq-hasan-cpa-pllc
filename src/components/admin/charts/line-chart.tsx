"use client";

/*
 * A client component on purpose, with no state and no effect: the Dashboard's page streams,
 * and React may send a large server-rendered tree in parts. A part that arrives later
 * inside an <svg> is parked in <svg style="display:none">, which the admin's CSP (no
 * 'unsafe-inline' for styles) refuses, once per part. A client component gets plain data
 * (numbers, words, links) and draws the whole <svg> in one go on the server, so the page
 * can only pause around it, in HTML, where React parks parts in <div hidden>.
 * Admin pages only; nothing here reaches a public page.
 */

export type Point = {
  key: string;
  /** The x-axis text (first, middle and last points only). */
  short: string;
  value: number;
  /** Where a click goes (H); a point without one is not a tab stop. */
  href?: string;
  /** The accessible name, for example "Dec 3: 4 leads". */
  label: string;
};
export type Series = { key: string; name: string; points: Point[] };

const HEIGHT = 168;
const TOP = 26; // room for the value shown on hover or focus
const BOTTOM = 24; // the x-axis text
const PAD = 3; // % of the width kept free at each side
const n = (v: number) => v.toLocaleString("en-US");

/**
 * A line chart drawn on the server (docs/admin-v2-plan.md H): one y-axis, one or two
 * series on the same scale (two measures of different scale are two charts, side by
 * side, never two axes). Horizontal positions are percentages, so text and markers keep
 * their real size at 375 and at 1440; markers sit in nested <svg>s placed by x and y.
 * Attributes and classes only (no style attribute, no script). Each point's value shows
 * next to it on hover and on keyboard focus; the series differ by marker shape and the
 * legend, not by colour alone.
 */
export function LineChart({ series, summary, legend }: { series: Series[]; summary: string; legend?: boolean }) {
  const count = series[0]?.points.length ?? 0;
  const max = Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.value)));
  const plot = HEIGHT - TOP - BOTTOM;
  const x = (i: number) => (count <= 1 ? 50 : PAD + (i * (100 - 2 * PAD)) / (count - 1));
  const y = (v: number) => TOP + (1 - v / max) * plot;
  const pct = (v: number) => `${v.toFixed(3)}%`;
  const ticks = [...new Set([0, Math.floor((count - 1) / 2), count - 1])].filter((i) => i >= 0);
  const anchor = (i: number) => (count <= 1 ? "middle" : i === 0 ? "start" : i === count - 1 ? "end" : "middle");

  return (
    <>
      {legend && series.length > 1 && (
        <ul className="adm-chart-legend">
          {series.map((s, k) => (
            <li key={s.key}>
              <svg width="12" height="12" aria-hidden="true" focusable="false" className={`adm-chart-s${k + 1}`}>
                {k === 0 ? <circle cx="6" cy="6" r="4.5" /> : <rect x="1.5" y="1.5" width="9" height="9" />}
              </svg>
              {s.name}
            </li>
          ))}
        </ul>
      )}
      <svg className="adm-chart-svg" width="100%" height={HEIGHT} role="group" aria-label={summary}>
        <line className="adm-chart-grid" x1="0" x2="100%" y1={TOP} y2={TOP} />
        <line className="adm-chart-axis" x1="0" x2="100%" y1={TOP + plot} y2={TOP + plot} />
        <text className="adm-chart-tick" x="0" y={TOP - 6}>
          {n(max)}
        </text>
        {ticks.map((i) => (
          <text key={i} className="adm-chart-tick" x={pct(x(i))} y={HEIGHT - 6} textAnchor={anchor(i)}>
            {series[0].points[i].short}
          </text>
        ))}
        {series.map((s, k) => (
          <g key={s.key} className={`adm-chart-s${k + 1}`}>
            {s.points.slice(1).map((p, i) => (
              <line
                key={p.key}
                className="adm-chart-line"
                x1={pct(x(i))}
                y1={y(s.points[i].value)}
                x2={pct(x(i + 1))}
                y2={y(p.value)}
              />
            ))}
            {s.points.map((p, i) => {
              const mark = (
                <>
                  <circle className="adm-chart-hit" r="12" />
                  {k === 0 ? (
                    <circle className="adm-chart-mark" r="4" />
                  ) : (
                    <rect className="adm-chart-mark" x="-4" y="-4" width="8" height="8" />
                  )}
                  <text className="adm-chart-tip" y={k === 0 ? -12 : 20} textAnchor={anchor(i)}>
                    {n(p.value)}
                  </text>
                </>
              );
              return (
                <svg key={p.key} x={pct(x(i))} y={y(p.value)} overflow="visible" className="adm-chart-pt">
                  {p.href ? (
                    <a href={p.href} aria-label={p.label}>
                      {mark}
                    </a>
                  ) : (
                    <g aria-hidden="true">{mark}</g>
                  )}
                </svg>
              );
            })}
          </g>
        ))}
      </svg>
    </>
  );
}
