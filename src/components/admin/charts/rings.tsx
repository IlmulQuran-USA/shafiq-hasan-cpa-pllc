"use client";

/*
 * A client component with no state, for the reason in ./column-chart.tsx (the streamed
 * page and the admin's CSP). Admin pages only.
 */

export type Ring = {
  key: string;
  name: string;
  /** 0 to 1, or null when there is nothing to divide by. */
  share: number | null;
  /** "12 of 15", shown under the name. */
  detail: string;
  /** The color class (adm-tone-cat-*). */
  tone: string;
};

const R = 34;
const C = 2 * Math.PI * R;

/**
 * The goals (DESIGN.md section 14): one progress ring each, the percent in its centre,
 * the name and the two counts beside it. The ring repeats the words, so it is hidden from
 * screen readers; the percent and the counts are text.
 */
export function Rings({ rings, none }: { rings: Ring[]; none: string }) {
  return (
    <ul className="adm-rings">
      {rings.map((r) => {
        const pct = r.share === null ? null : Math.round(r.share * 100);
        return (
          <li key={r.key} className={`adm-ring ${r.tone}`}>
            <span className="adm-ring-svg">
              <svg viewBox="0 0 80 80" width="80" height="80" aria-hidden="true" focusable="false">
                <circle className="adm-ring-track" cx="40" cy="40" r={R} />
                {r.share !== null && r.share > 0 && (
                  <circle
                    className="adm-ring-fill"
                    cx="40"
                    cy="40"
                    r={R}
                    transform="rotate(-90 40 40)"
                    strokeDasharray={`${(Math.min(1, r.share) * C).toFixed(2)} ${C.toFixed(2)}`}
                  />
                )}
              </svg>
              <span className="adm-ring-pct">{pct === null ? none : `${pct}%`}</span>
            </span>
            <span className="adm-ring-text">
              <span className="adm-ring-name">{r.name}</span>
              <span className="adm-note">{r.detail}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
