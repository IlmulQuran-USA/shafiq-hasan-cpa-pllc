"use client";

/*
 * A client component with no state, for the reason in ./column-chart.tsx (the streamed
 * page and the admin's CSP). Admin pages only. Its shapes come as props from the page
 * (a server component), which reads them from src/lib/admin/world-map.ts (server-only),
 * so the map's data is in the page's HTML, never in a browser bundle.
 */

export type MapCountry = {
  /** The shade: 3 to 7 of the blue scale (mapStep), or 0 for no visits. */
  step: number;
  /** "United States: 98 visitors, 2 leads". */
  label: string;
};

/**
 * Visitors by country on an Equal Earth map (DESIGN.md section 14): a country with no
 * visits in --adm-map-land, one with visits in steps 3 to 7 of the blue scale (mapStep in
 * dashboard.ts: a square-root scale, never the two faintest steps), white outlines. A country with visits is a tab stop; hover and keyboard focus show
 * its name and numbers at its centre. The rows beside the map and the table hold the same
 * numbers for screen readers, so the map is a group with a summary only.
 */
export function WorldMap({
  width,
  height,
  shapes,
  countries,
  summary,
}: {
  width: number;
  height: number;
  shapes: readonly (readonly [string | null, string, number, number])[];
  countries: Record<string, MapCountry>;
  summary: string;
}) {
  const shaded = shapes.filter(([code]) => code && countries[code]?.step);
  return (
    <svg
      className="adm-map"
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      role="group"
      aria-label={summary}
    >
      <g aria-hidden="true">
        {shapes.map(([code, d], i) =>
          code && countries[code]?.step ? null : <path key={code ?? `x${i}`} className="adm-map-c adm-seq-0" d={d} />,
        )}
      </g>
      {shaded.map(([code, d]) => (
        <path key={code!} className={`adm-map-c adm-seq-${countries[code!].step}`} d={d} aria-hidden="true" />
      ))}
      {/* The marks that answer hover and focus, drawn last so a tooltip is never under a country. */}
      {shaded.map(([code, d, x, y]) => {
        const c = countries[code!];
        const anchor = x < width * 0.2 ? "start" : x > width * 0.8 ? "end" : "middle";
        return (
          <g key={`t${code}`} className="adm-map-pt" tabIndex={0} role="img" aria-label={c.label}>
            <path className="adm-map-hit" d={d} />
            <text className="adm-map-tip" x={x} y={y} dy="-10" textAnchor={anchor}>
              {c.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export type CountryRow = { key: string; name: string; people: number; leads: number };

const n = (v: number) => v.toLocaleString("en-US");

/**
 * The country rows under the map: the name, a bar of its visitors against the first row,
 * the visitors and the leads as plain figures. The countries do not link: the Leads list
 * has no country (a country is a count, never tied to a lead).
 */
export function CountryList({
  head,
  rows,
}: {
  head: { name: string; visitors: string; leads: string };
  rows: CountryRow[];
}) {
  const max = Math.max(1, ...rows.map((r) => r.people));
  // Two halves: one column under the map on a narrow card, two side by side on a wide one
  // (admin.css, a container query). The second list goes on counting where the first ends.
  const half = Math.ceil(rows.length / 2);
  const parts = [rows.slice(0, half), rows.slice(half)].filter((p) => p.length > 0);
  return (
    <div className="adm-geo-list">
      {parts.map((part, i) => (
        <div key={i} className="adm-geo-col">
          <p className={i === 0 ? "adm-geo-head" : "adm-geo-head adm-geo-head-2"} aria-hidden="true">
            <span>{head.name}</span>
            <span>{head.visitors}</span>
            <span>{head.leads}</span>
          </p>
          <ol className="adm-geo-rows" start={i === 0 ? undefined : half + 1}>
            {part.map((r) => (
              <li key={r.key} className="adm-geo-row">
                <span className="adm-geo-name">{r.name}</span>
                <span className="adm-geo-num">
                  <span className="adm-sr">{head.visitors}: </span>
                  <strong>{n(r.people)}</strong>
                </span>
                <span className="adm-geo-num">
                  <span className="adm-sr">{head.leads}: </span>
                  {n(r.leads)}
                </span>
                <svg className="adm-geo-bar" width="100%" height="8" aria-hidden="true" focusable="false">
                  <rect className="adm-bar-track" width="100%" height="8" rx="4" />
                  {r.people > 0 && (
                    <rect className="adm-bar-fill" width={`${Math.max(2, (r.people / max) * 100).toFixed(2)}%`} height="8" rx="4" />
                  )}
                </svg>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
