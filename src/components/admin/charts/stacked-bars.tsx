"use client";

/*
 * A client component with no state, for the reason in ./column-chart.tsx (the streamed
 * page and the admin's CSP). Admin pages only.
 */

export type Segment = { key: string; name: string; value: number; tone: string; href: string; label: string };
export type StackRow = { key: string; name: string; href: string; segments: Segment[] };

const n = (v: number) => v.toLocaleString("en-US");

/**
 * Per person, one bar a person split by status (DESIGN.md section 14): segments in the
 * status colors with a 2px white gap, each a link to that person's leads with that status;
 * the person's name links to all their leads, and the total is a plain figure. A legend
 * above names the statuses; the table under the chart holds the same numbers.
 */
export function StackedBars({ rows, legend, summary }: { rows: StackRow[]; legend: { key: string; name: string; tone: string }[]; summary: string }) {
  const max = Math.max(1, ...rows.map((r) => r.segments.reduce((s, x) => s + x.value, 0)));
  return (
    <div className="adm-sbars">
      <ul className="adm-chart-legend">
        {legend.map((l) => (
          <li key={l.key} className={l.tone}>
            <span className="adm-legend-mark" aria-hidden="true" />
            {l.name}
          </li>
        ))}
      </ul>
      <ol className="adm-sbars-list" aria-label={summary}>
        {rows.map((r) => {
          const total = r.segments.reduce((s, x) => s + x.value, 0);
          let at = 0;
          return (
            <li key={r.key} className="adm-sbar">
              <a href={r.href} className="adm-sbar-name">
                {r.name}
              </a>{" "}
              <span className="adm-sbar-total">{n(total)}</span>
              <svg className="adm-sbar-svg" width="100%" height="16" role="group" aria-label={r.name}>
                <rect className="adm-bar-track" width="100%" height="16" rx="4" />
                {r.segments
                  .filter((s) => s.value > 0)
                  .map((s) => {
                    const w = (s.value / max) * 100;
                    const x = at;
                    at += w;
                    return (
                      <a key={s.key} href={s.href} aria-label={s.label} className={`adm-sbar-seg ${s.tone}`}>
                        <rect x={`${x.toFixed(3)}%`} width={`${w.toFixed(3)}%`} height="16" rx="4" />
                      </a>
                    );
                  })}
              </svg>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
