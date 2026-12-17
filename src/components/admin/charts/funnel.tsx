"use client";

/*
 * A client component with no state, for the reason in ./column-chart.tsx (the streamed
 * page and the admin's CSP). Admin pages only.
 */

export type Step = {
  key: string;
  name: string;
  value: number;
  /** "40% of the step before", or empty for the first step. */
  share: string;
  /** Where a click goes (a step of leads); visitors are not leads, so no link. */
  href?: string;
  /** The accessible name of the link. */
  label: string;
};

const n = (v: number) => v.toLocaleString("en-US");

/**
 * From visit to client (DESIGN.md section 14): one flat bar a step, as wide as its number
 * against the first, each darker than the one before (--adm-funnel-1, then the blue scale's steps 3 to 6), with
 * its name, number and share of the step before as text. A step of leads opens its list.
 */
export function Funnel({ steps, summary }: { steps: Step[]; summary: string }) {
  const max = Math.max(1, ...steps.map((s) => s.value));
  return (
    <ol className="adm-funnel" aria-label={summary}>
      {steps.map((s, i) => {
        const body = (
          <>
            <span className="adm-funnel-name">{s.name}</span> <span className="adm-funnel-value">{n(s.value)}</span>{" "}
            {s.share && <span className="adm-funnel-share">{s.share}</span>}
            <svg className="adm-funnel-svg" width="100%" height="20" aria-hidden="true" focusable="false">
              <rect className="adm-funnel-track" width="100%" height="20" rx="4" />
              {s.value > 0 && (
                <>
                  <rect className={`adm-funnel-bar adm-funnel-${i + 1}`} width="12" height="20" rx="4" />
                  <rect
                    className={`adm-funnel-bar adm-funnel-${i + 1}`}
                    width={`${((s.value / max) * 100).toFixed(2)}%`}
                    height="20"
                    rx="4"
                  />
                </>
              )}
            </svg>
          </>
        );
        return (
          <li key={s.key}>
            {s.href ? (
              <a href={s.href} className="adm-funnel-step adm-funnel-link" aria-label={s.label}>
                {body}
              </a>
            ) : (
              <div className="adm-funnel-step">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
