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

import { niceScale, tickClass, ticksShown } from "@/lib/admin/chart-scale";

export type Column = {
  key: string;
  /** The x-axis text, shown for some columns only (fewer on a narrow chart). */
  short: string;
  value: number;
  /** Where a click goes: the Leads list for this column's dates. */
  href: string;
  /** The accessible name, for example "Dec 3: 4 leads". */
  label: string;
  /** The same place in the period before (Admin v3), drawn as a line on the same axis. */
  before?: number;
};

const AXIS = 28; // the x-axis row, in step with .adm-cols-x in admin.css
const n = (v: number) => v.toLocaleString("en-US");
const pct = (v: number) => `${v.toFixed(3)}%`;

/**
 * Leads over time as columns (DESIGN.md section 14): rounded tops, light grid lines, whole-
 * number y ticks (HTML beside the SVG, so their text keeps its size), the value on hover
 * and on keyboard focus. Every column is a link to its dates in the Leads list.
 * The plot fills the height it is given (at least 220px, see .adm-cols), so positions are
 * percentages both ways. Attributes and classes only.
 */
export function ColumnChart({
  columns,
  summary,
  legend,
  tone,
}: {
  columns: Column[];
  summary: string;
  /** With a line for the period before: the two series' names, shown as a legend. */
  legend?: { current: string; before: string };
  /** The columns' color class (default: the first category color). */
  tone?: string;
}) {
  const withLine = columns.some((c) => c.before !== undefined);
  const { top, ticks } = niceScale(Math.max(0, ...columns.flatMap((c) => [c.value, c.before ?? 0])));
  const count = Math.max(1, columns.length);
  const slot = 100 / count;
  const width = slot * (count > 20 ? 0.7 : 0.56);
  const y = (v: number) => (1 - v / top) * 100;
  const anchor = (i: number) => (count === 1 ? "middle" : i === 0 ? "start" : i === count - 1 ? "end" : "middle");
  const at = (i: number) =>
    anchor(i) === "start" ? slot * i : anchor(i) === "end" ? slot * (i + 1) : slot * i + slot / 2;
  const shown = ticksShown(columns.length);

  const line = withLine
    ? columns.map((c, i) => `${(slot * i + slot / 2) * 10},${(y(c.before ?? 0) * 10).toFixed(1)}`).join(" L")
    : "";

  return (
    <div className={`adm-cols${tone ? ` ${tone}` : ""}${legend ? " adm-cols-legend" : ""}`}>
      {legend && withLine && (
        <ul className="adm-chart-legend adm-cols-key">
          <li>
            <svg width="12" height="12" aria-hidden="true" focusable="false" className="adm-key-col">
              <rect x="1" y="1" width="10" height="10" rx="2" />
            </svg>
            {legend.current}
          </li>
          <li>
            <svg width="16" height="12" aria-hidden="true" focusable="false" className="adm-key-line">
              <line x1="0" x2="16" y1="6" y2="6" />
              <circle cx="8" cy="6" r="4" />
            </svg>
            {legend.before}
          </li>
        </ul>
      )}
      <div className="adm-axis-y" aria-hidden="true">
        {[...ticks].reverse().map((t) => (
          <span key={t}>{n(t)}</span>
        ))}
      </div>
      <svg className="adm-cols-svg" width="100%" height="100%" role="group" aria-label={summary}>
        {ticks.map((t) => (
          <line
            key={t}
            className={t === 0 ? "adm-chart-axis" : "adm-chart-grid"}
            x1="0"
            x2="100%"
            y1={pct(y(t))}
            y2={pct(y(t))}
          />
        ))}
        {columns.map((c, i) => {
          const h = (c.value / top) * 100;
          const x = pct(slot * i + (slot - width) / 2);
          return (
            <a key={c.key} href={c.href} aria-label={c.label} className="adm-col">
              <rect className="adm-col-hit" x={pct(slot * i)} y="0" width={pct(slot)} height="100%" />
              {c.value > 0 && (
                // A rounded column with square lower corners: its lower half drawn again, square.
                <g className="adm-col-bar">
                  <rect x={x} y={pct(y(c.value))} width={pct(width)} height={pct(h)} rx="4" />
                  <rect x={x} y={pct(y(c.value) + h / 2)} width={pct(width)} height={pct(h / 2)} />
                </g>
              )}
              <text className="adm-chart-tip" x={pct(at(i))} y={pct(y(c.value))} dy="-8" textAnchor={anchor(i)}>
                {n(c.value)}
              </text>
              {c.before !== undefined && (
                <text
                  className="adm-chart-tip adm-chart-tip-before"
                  x={pct(at(i))}
                  y={pct(y(c.before))}
                  dy="22"
                  textAnchor={anchor(i)}
                >
                  {n(c.before)}
                </text>
              )}
            </a>
          );
        })}
        {withLine && (
          // The period before: a 2px line with 8px markers, on the same axis (one axis only).
          <g className="adm-cols-line" aria-hidden="true">
            <svg x="0" y="0" width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="none">
              <path d={`M${line}`} vectorEffect="non-scaling-stroke" />
            </svg>
            {columns.map((c, i) => (
              <circle key={c.key} cx={pct(slot * i + slot / 2)} cy={pct(y(c.before ?? 0))} r="4" />
            ))}
          </g>
        )}
      </svg>
      <svg className="adm-cols-x" width="100%" height={AXIS} aria-hidden="true" focusable="false">
        {columns.map((c, i) => {
          const s = shown(i);
          return s.any ? (
            <text
              key={c.key}
              className={tickClass(s.wide, s.narrow)}
              x={pct(at(i))}
              y={AXIS - 8}
              textAnchor={anchor(i)}
            >
              {c.short}
            </text>
          ) : null;
        })}
      </svg>
    </div>
  );
}
