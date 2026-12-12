"use client";

/*
 * A client component with no state, for the reason in ./column-chart.tsx (the streamed
 * page and the admin's CSP). Admin pages only.
 */

import { useId } from "react";
import { niceScale, tickClass, ticksShown } from "@/lib/admin/chart-scale";

export type Point = {
  key: string;
  /** The x-axis text, shown for some points only (fewer on a narrow chart). */
  short: string;
  value: number;
  /** Where a click goes (H); a point without one is not a tab stop. */
  href?: string;
  /** The accessible name, for example "Dec 3: 4 leads". */
  label: string;
};
export type Series = { key: string; name: string; points: Point[] };

const PAD = 2; // % of the width kept free at each side
const n = (v: number) => v.toLocaleString("en-US");

/**
 * A filled area chart drawn on the server (DESIGN.md section 14): one y-axis, one or two
 * series on the same scale (two measures of different scale are two charts, never two
 * axes). The fill and the line are stretched to the width (a viewBox without aspect, the
 * line kept 2px); the markers and text are placed by percentages, so they keep their real
 * size at 375 and at 1440. The y-axis shows 0 and whole-number ticks between, as the
 * columns do (HTML beside the SVG; their place is kept in step with .adm-area-y). Each point's value shows on hover and on keyboard focus; two
 * series differ by marker shape (circle, square) and the legend, not by color alone.
 * `small` draws a compact chart (one of two aligned charts): smaller marks, the same links.
 */
export function AreaChart({
  series,
  summary,
  legend,
  small,
}: {
  series: Series[];
  summary: string;
  legend?: boolean;
  small?: boolean;
}) {
  const id = `a${useId().replace(/[^A-Za-z0-9]/g, "")}`;
  // Kept in step with .adm-area-y and .adm-area-small .adm-area-y in admin.css.
  const TOP = small ? 18 : 26;
  const BOTTOM = small ? 22 : 26;
  const HEIGHT = small ? 112 : 220;
  const plot = HEIGHT - TOP - BOTTOM;
  const count = series[0]?.points.length ?? 0;
  const { top, ticks } = niceScale(Math.max(0, ...series.flatMap((s) => s.points.map((p) => p.value))), small ? 2 : 4);
  const x = (i: number) => (count <= 1 ? 50 : PAD + (i * (100 - 2 * PAD)) / (count - 1));
  const y = (v: number) => TOP + (1 - v / top) * plot;
  const pct = (v: number) => `${v.toFixed(3)}%`;
  const anchor = (i: number) => (count <= 1 ? "middle" : i === 0 ? "start" : i === count - 1 ? "end" : "middle");
  const base = TOP + plot;
  const shown = ticksShown(count);

  return (
    <div className="adm-areachart">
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
      <div className={`adm-area-plot${small ? " adm-area-small" : ""}`}>
        <div className="adm-axis-y adm-area-y" aria-hidden="true">
          {[...ticks].reverse().map((t) => (
            <span key={t}>{n(t)}</span>
          ))}
        </div>
        <svg
          className={`adm-chart-svg${small ? " adm-chart-small" : ""}`}
          width="100%"
          height={HEIGHT}
          role="group"
          aria-label={summary}
        >
          {ticks.map((t) => (
            <line
              key={t}
              className={t === 0 ? "adm-chart-axis" : "adm-chart-grid"}
              x1="0"
              x2="100%"
              y1={y(t)}
              y2={y(t)}
            />
          ))}
          {series[0]?.points.map((p, i) => {
            const s = shown(i);
            return s.any ? (
              <text
                key={p.key}
                className={tickClass(s.wide, s.narrow)}
                x={pct(x(i))}
                y={HEIGHT - 6}
                textAnchor={anchor(i)}
              >
                {p.short}
              </text>
            ) : null;
          })}
          {/* The fills and lines, stretched to the width: 1000 units are 100%. */}
          <svg x="0" y="0" width="100%" height={HEIGHT} viewBox={`0 0 1000 ${HEIGHT}`} preserveAspectRatio="none">
            {series.map((s, k) => {
              const line = s.points.map((p, i) => `${(x(i) * 10).toFixed(1)},${y(p.value).toFixed(1)}`);
              if (line.length === 0) return null;
              const first = (x(0) * 10).toFixed(1);
              const last = (x(s.points.length - 1) * 10).toFixed(1);
              return (
                <g key={s.key} className={`adm-chart-s${k + 1}`}>
                  <defs>
                    <linearGradient id={`${id}g${k}`} x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0" className="adm-area-top" />
                      <stop offset="1" className="adm-area-bottom" />
                    </linearGradient>
                  </defs>
                  <path
                    className="adm-area-fill"
                    fill={`url(#${id}g${k})`}
                    d={`M${first},${base} L${line.join(" L")} L${last},${base} Z`}
                  />
                  <path className="adm-area-line" d={`M${line.join(" L")}`} vectorEffect="non-scaling-stroke" />
                </g>
              );
            })}
          </svg>
          {series.map((s, k) => (
            <g key={s.key} className={`adm-chart-s${k + 1}`}>
              {s.points.map((p, i) => {
                const mark = (
                  <>
                    <circle className="adm-chart-hit" r="12" />
                    {k === 0 ? (
                      <circle className="adm-chart-mark" r={small ? 3 : 4} />
                    ) : (
                      <rect className="adm-chart-mark" x="-4" y="-4" width="8" height="8" />
                    )}
                    <text className="adm-chart-tip" y={k === 0 ? -14 : 24} textAnchor={anchor(i)}>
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
      </div>
    </div>
  );
}
