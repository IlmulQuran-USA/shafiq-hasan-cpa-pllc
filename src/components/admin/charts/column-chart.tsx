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

import { useId } from "react";
import { niceScale } from "@/lib/admin/chart-scale";

export type Column = {
  key: string;
  /** The x-axis text, shown when `showShort`. */
  short: string;
  showShort: boolean;
  value: number;
  /** Where a click goes: the Leads list for this column's dates. */
  href: string;
  /** The accessible name, for example "Dec 3: 4 leads". */
  label: string;
};

// Kept in step with .adm-cols-y in admin.css (its height and top margin).
const TOP = 16;
const PLOT = 220;
const AXIS = 28;
const HEIGHT = TOP + PLOT + AXIS;
const n = (v: number) => v.toLocaleString("en-US");

/**
 * Leads over time as columns (DESIGN.md section 14): rounded tops, light grid lines, whole-
 * number y ticks (HTML beside the SVG, so their text keeps its size), the value on hover
 * and on keyboard focus. Every column is a link to its dates in the Leads list.
 * Horizontal positions are percentages; heights are pixels. Attributes and classes only.
 */
export function ColumnChart({ columns, summary }: { columns: Column[]; summary: string }) {
  const id = `c${useId().replace(/[^A-Za-z0-9]/g, "")}`;
  const { top, ticks } = niceScale(Math.max(0, ...columns.map((c) => c.value)));
  const count = Math.max(1, columns.length);
  const slot = 100 / count;
  const width = slot * (count > 20 ? 0.7 : 0.56);
  const y = (v: number) => TOP + PLOT - (v / top) * PLOT;
  const pct = (v: number) => `${v.toFixed(3)}%`;
  const anchor = (i: number) => (count === 1 ? "middle" : i === 0 ? "start" : i === count - 1 ? "end" : "middle");
  const at = (i: number) =>
    anchor(i) === "start" ? slot * i : anchor(i) === "end" ? slot * (i + 1) : slot * i + slot / 2;

  return (
    <div className="adm-cols">
      <div className="adm-cols-y" aria-hidden="true">
        {[...ticks].reverse().map((t) => (
          <span key={t}>{n(t)}</span>
        ))}
      </div>
      <svg className="adm-cols-svg" width="100%" height={HEIGHT} role="group" aria-label={summary}>
        <defs>
          <clipPath id={id}>
            <rect x="0" y="0" width="100%" height={TOP + PLOT} />
          </clipPath>
        </defs>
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
        <g clipPath={`url(#${id})`}>
          {columns.map((c, i) => (
            <a key={c.key} href={c.href} aria-label={c.label} className="adm-col">
              <rect className="adm-col-hit" x={pct(slot * i)} y={TOP} width={pct(slot)} height={PLOT} />
              {c.value > 0 && (
                // 4px taller than the value, its lower corners under the clip: rounded tops only.
                <rect
                  className="adm-col-bar"
                  x={pct(slot * i + (slot - width) / 2)}
                  y={y(c.value)}
                  width={pct(width)}
                  height={(c.value / top) * PLOT + 4}
                  rx="4"
                />
              )}
              <text className="adm-chart-tip" x={pct(at(i))} y={Math.max(y(c.value) - 8, 14)} textAnchor={anchor(i)}>
                {n(c.value)}
              </text>
            </a>
          ))}
        </g>
        {columns.map((c, i) =>
          c.showShort ? (
            <text key={c.key} className="adm-chart-tick" x={pct(at(i))} y={HEIGHT - 8} textAnchor={anchor(i)}>
              {c.short}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}
