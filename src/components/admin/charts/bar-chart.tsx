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

export type Bar = {
  key: string;
  name: string;
  value: number;
  /** Where a click goes: the matching filtered table (H). None for a bar at 0: it is no link. */
  href?: string;
  /** The accessible name, for example "Contact form: 14 leads". */
  label: string;
  /** The color class: adm-tone-cat-1 to -6, adm-tone-cat-none, or a status's adm-tone-st-*. */
  tone: string;
};

const n = (v: number) => v.toLocaleString("en-US");

/**
 * A horizontal bar chart (docs/admin-v2-plan.md H). Each bar is a link to its filtered
 * table, so it works with the keyboard and without JavaScript. The name and value are
 * HTML text beside the bar, so long names wrap on a phone; the bar itself is an SVG
 * rectangle sized by attributes only (no style attribute: the admin's CSP has no
 * 'unsafe-inline'). Each bar has its own color of the palette (DESIGN.md section 14), on
 * an 8px rounded track; its name and value are always shown, so color is never the only key.
 * Only the name looks like a link; the value is a plain figure.
 */
function BarBody({ b, max }: { b: Bar; max: number }) {
  return (
    <>
      {/* The space keeps the visible text ("Contact form 14") inside a link's name. */}
      <span className="adm-bar-name">{b.name}</span> <span className="adm-bar-value">{n(b.value)}</span>
      <svg className="adm-bar-svg" width="100%" height="8" aria-hidden="true" focusable="false">
        <rect className="adm-bar-track" width="100%" height="8" rx="4" />
        {b.value > 0 && (
          // At least 12px long, never a dot: a 12px bar under the one to scale.
          <>
            <rect className="adm-bar-fill" width="12" height="8" rx="4" />
            <rect className="adm-bar-fill" width={`${((b.value / max) * 100).toFixed(2)}%`} height="8" rx="4" />
          </>
        )}
      </svg>
    </>
  );
}

export function BarChart({ bars, summary }: { bars: Bar[]; summary: string }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <ol className="adm-bars" aria-label={summary}>
      {bars.map((b) => (
        <li key={b.key}>
          {b.href ? (
            <a href={b.href} className={`adm-bar ${b.tone}`} aria-label={b.label}>
              <BarBody b={b} max={max} />
            </a>
          ) : (
            // An option with no leads: its name, 0 and the empty track, as plain text.
            <div className={`adm-bar ${b.tone}`}>
              <BarBody b={b} max={max} />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
