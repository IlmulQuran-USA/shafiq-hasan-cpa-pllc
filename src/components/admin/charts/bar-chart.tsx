export type Bar = {
  key: string;
  name: string;
  value: number;
  /** Where a click goes: the matching filtered table (H). */
  href: string;
  /** The accessible name, for example "Contact form: 14 leads". */
  label: string;
};

const n = (v: number) => v.toLocaleString("en-US");

/**
 * A horizontal bar chart (docs/admin-v2-plan.md H). Each bar is a link to its filtered
 * table, so it works with the keyboard and without JavaScript. The name and value are
 * HTML text beside the bar, so long names wrap on a phone; the bar itself is an SVG
 * rectangle sized by attributes only (no style attribute: the admin's CSP has no
 * 'unsafe-inline'). One series, one colour; the value is always shown.
 */
export function BarChart({ bars, summary }: { bars: Bar[]; summary: string }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <ol className="adm-bars" aria-label={summary}>
      {bars.map((b) => (
        <li key={b.key}>
          <a href={b.href} className="adm-bar" aria-label={b.label}>
            <span className="adm-bar-name">{b.name}</span>
            <span className="adm-bar-value">{n(b.value)}</span>
            <svg className="adm-bar-svg" width="100%" height="10" aria-hidden="true" focusable="false">
              <rect className="adm-bar-track" width="100%" height="10" rx="4" />
              {b.value > 0 && (
                <rect className="adm-bar-fill" width={`${((b.value / max) * 100).toFixed(2)}%`} height="10" rx="4" />
              )}
            </svg>
          </a>
        </li>
      ))}
    </ol>
  );
}
