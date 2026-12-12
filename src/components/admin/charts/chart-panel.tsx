import type { ReactNode } from "react";

export type ChartTable = {
  caption: string;
  head: string[];
  /** The first cell names the row; the others are numbers. */
  rows: { key: string; cells: ReactNode[] }[];
};

/**
 * One chart on the Dashboard or the Visitors page (docs/admin-v2-plan.md H): a title, the
 * chart itself, and under it a "Show as a table" disclosure with the same data in a real
 * table, for everyone and for screen readers. No JavaScript: <details> opens by itself.
 */
export function ChartPanel({
  id,
  title,
  note,
  showTable,
  table,
  children,
}: {
  id: string;
  title: string;
  note?: ReactNode;
  showTable: string;
  table: ChartTable;
  children: ReactNode;
}) {
  return (
    <section className="adm-panel adm-chart" aria-labelledby={id}>
      <h3 id={id} className="adm-chart-title">
        {title}
      </h3>
      {note && <p className="adm-chart-note">{note}</p>}
      {children}
      <details className="adm-chart-table">
        <summary>{showTable}</summary>
        {/* It may scroll sideways and holds no link: a tab stop, with a name (a group, not a
            region: the chart's own section is the landmark). */}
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
    </section>
  );
}
