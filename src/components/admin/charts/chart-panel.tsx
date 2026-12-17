import type { ReactNode } from "react";

export type ChartTable = {
  caption: string;
  head: string[];
  /** The first cell names the row; the others are numbers. */
  rows: { key: string; cells: ReactNode[] }[];
};

/**
 * A card of the Dashboard and the Visitors page (DESIGN.md section 14): a head with the
 * title on the left and a small badge on the right, a rule under it, then the body.
 * A region named by its title.
 */
export function Card({
  id,
  title,
  badge,
  action,
  className,
  children,
}: {
  id: string;
  title: string;
  /** A short fact beside the title, for example "39 leads". */
  badge?: ReactNode;
  /** A link beside the title, for example "View all leads". */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`adm-dash-card${className ? ` ${className}` : ""}`} aria-labelledby={id}>
      <div className="adm-card-head">
        <h2 id={id} className="adm-card-title">
          {title}
        </h2>
        {badge !== undefined && <span className="adm-badge">{badge}</span>}
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * The same data as a chart, in a real table under a "Show as a table" disclosure, for
 * everyone and for screen readers (docs/admin-v2-plan.md H). No JavaScript: <details>
 * opens by itself.
 */
export function ChartTableDetails({ showTable, table }: { showTable: string; table: ChartTable }) {
  return (
    <details className="adm-chart-table">
      <summary>{showTable}</summary>
      {/* It may scroll sideways: a tab stop, with a name (a group, not a region: the card
          is the landmark). */}
      <div className="adm-table-wrap" tabIndex={0} role="group" aria-label={table.caption}>
        <table className="adm-table">
          <caption className="adm-sr">{table.caption}</caption>
          <thead>
            <tr>
              {table.head.map((h, i) => (
                <th key={h} scope="col" className={i > 0 ? "adm-num" : undefined}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r) => (
              <tr key={r.key}>
                {r.cells.map((c, i) =>
                  i === 0 ? (
                    <th key={i} scope="row" data-label={table.head[0]}>
                      {c}
                    </th>
                  ) : (
                    <td key={i} data-label={table.head[i]} className="adm-num">
                      {c}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * A chart in its card: the card, an optional note, the chart, and its table. A card that
 * shows only a sentence (empty, a first day, the counter off) passes no table, so it has no
 * "Show as a table" link.
 */
export function ChartPanel({
  id,
  title,
  badge,
  note,
  showTable,
  table,
  className,
  children,
}: {
  id: string;
  title: string;
  badge?: ReactNode;
  note?: ReactNode;
  showTable: string;
  table?: ChartTable;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card id={id} title={title} badge={badge} className={`adm-chart${className ? ` ${className}` : ""}`}>
      {note && <p className="adm-chart-note">{note}</p>}
      <div className="adm-chart-body">{children}</div>
      {table && <ChartTableDetails showTable={showTable} table={table} />}
    </Card>
  );
}
