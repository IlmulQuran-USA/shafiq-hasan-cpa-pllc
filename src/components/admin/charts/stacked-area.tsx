"use client";

/*
 * A client component with no state, for the reason in ./column-chart.tsx (the streamed
 * page and the admin's CSP). Admin pages only.
 */

import { niceScale, tickClass, ticksShown } from "@/lib/admin/chart-scale";

export type Layer = { key: string; name: string; tone: string; values: number[] };
export type XPoint = { key: string; short: string; label: string };

const n = (v: number) => v.toLocaleString("en-US");
const HEIGHT = 240;
const TOP = 16;
const BOTTOM = 26;
const PAD = 2;

/**
 * Visits over time by source (DESIGN.md section 14): areas stacked from the bottom in a
 * fixed order, each a category color with a 2px white edge, one y-axis from 0. A legend
 * names every layer; hovering an entry dims the others (CSS :has(), no script). Each
 * point in time is a column that, on hover or keyboard focus, shows a crosshair and its
 * numbers. The table under the chart holds the same numbers.
 */
export function StackedArea({
  layers,
  points,
  summary,
}: {
  layers: Layer[];
  points: XPoint[];
  summary: string;
}) {
  const count = points.length;
  const totals = points.map((_, i) => layers.reduce((s, l) => s + (l.values[i] ?? 0), 0));
  const { top, ticks } = niceScale(Math.max(0, ...totals));
  const plot = HEIGHT - TOP - BOTTOM;
  const x = (i: number) => (count <= 1 ? 50 : PAD + (i * (100 - 2 * PAD)) / (count - 1));
  const y = (v: number) => TOP + (1 - v / top) * plot;
  const pct = (v: number) => `${v.toFixed(3)}%`;
  const anchor = (i: number) => (count <= 1 ? "middle" : i === 0 ? "start" : i === count - 1 ? "end" : "middle");
  const shown = ticksShown(count);
  // Each layer's top edge: the sum of it and the layers under it.
  const tops = layers.map((_, k) => points.map((_, i) => layers.slice(0, k + 1).reduce((s, l) => s + (l.values[i] ?? 0), 0)));
  const slot = count > 0 ? (100 - 2 * PAD) / Math.max(1, count - 1) : 100;

  return (
    <div className="adm-stack">
      <ul className="adm-chart-legend adm-stack-legend">
        {layers.map((l) => (
          <li key={l.key} className={`adm-stack-key adm-stack-key-${l.key} ${l.tone}`}>
            <span className="adm-legend-mark" aria-hidden="true" />
            {l.name}
          </li>
        ))}
      </ul>
      <div className="adm-area-plot">
        <div className="adm-axis-y adm-stack-y" aria-hidden="true">
          {[...ticks].reverse().map((t) => (
            <span key={t}>{n(t)}</span>
          ))}
        </div>
        <svg className="adm-chart-svg adm-stack-svg" width="100%" height={HEIGHT} role="group" aria-label={summary}>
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
          {points.map((p, i) => {
            const s = shown(i);
            return s.any ? (
              <text key={p.key} className={tickClass(s.wide, s.narrow)} x={pct(x(i))} y={HEIGHT - 6} textAnchor={anchor(i)}>
                {p.short}
              </text>
            ) : null;
          })}
          <svg x="0" y="0" width="100%" height={HEIGHT} viewBox={`0 0 1000 ${HEIGHT}`} preserveAspectRatio="none">
            {/* From the top layer down, so each lower layer is drawn over the one above's fill. */}
            {[...layers.keys()].reverse().map((k) => {
              const upper = tops[k].map((v, i) => `${(x(i) * 10).toFixed(1)},${y(v).toFixed(1)}`);
              const lower = (k === 0 ? points.map(() => 0) : tops[k - 1])
                .map((v, i) => `${(x(i) * 10).toFixed(1)},${y(v).toFixed(1)}`)
                .reverse();
              if (upper.length === 0) return null;
              return (
                <path
                  key={layers[k].key}
                  className={`adm-stack-area adm-stack-area-${layers[k].key} ${layers[k].tone}`}
                  d={`M${upper.join(" L")} L${lower.join(" L")} Z`}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>
          {points.map((p, i) => (
            <g key={p.key} className="adm-x" tabIndex={0} role="img" aria-label={p.label}>
              <rect
                className="adm-x-hit"
                x={pct(Math.max(0, x(i) - slot / 2))}
                y="0"
                width={pct(Math.min(slot, 100))}
                height={HEIGHT - BOTTOM}
              />
              <line className="adm-x-line" x1={pct(x(i))} x2={pct(x(i))} y1={TOP} y2={HEIGHT - BOTTOM} />
              <text className="adm-chart-tip" x={pct(x(i))} y={y(totals[i])} dy="-8" textAnchor={anchor(i)}>
                {n(totals[i])}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
