import type { Metadata } from "next";
import Link from "next/link";
import { ExportButton } from "@/components/admin/export-button";
import { AdminUnavailable, rpcCode } from "@/lib/admin/access";
import {
  fill,
  formatWhen,
  fullName,
  isStatus,
  LIST_PAGE,
  pageParam,
  STATUSES,
  type LeadStatus,
} from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import { adminText } from "@/lib/admin/text";

export const metadata: Metadata = { title: adminText.leads.title };

const t = adminText.leads;
const statusText = adminText.statuses as Record<LeadStatus, string>;
const formText = adminText.forms as Record<string, string>;

const href = (status: LeadStatus | null, page = 1) => {
  const q = new URLSearchParams();
  if (status) q.set("status", status);
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `/admin/leads?${s}` : "/admin/leads";
};

/**
 * /admin/leads: the leads, newest first, 25 a page, with a status filter. Only the columns
 * shown here leave the database (admin_list_leads), and the view is logged there.
 */
export default async function LeadsPage({ searchParams }: PageProps<"/admin/leads">) {
  const { supabase } = await requireStaffPage();
  const params = await searchParams;
  const status = isStatus(params.status) ? params.status : null;
  const page = pageParam(params.page);

  const { data, error } = await supabase.rpc("admin_list_leads", { p_status: status, p_page: page });
  if (error) throw new AdminUnavailable(rpcCode(error));
  const rows = data ?? [];
  const total = rows[0]?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / LIST_PAGE));
  // Past the last page the count is unknown (it comes with the rows), not zero.
  const pastEnd = rows.length === 0 && page > 1;

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-title">{t.title}</h1>
          <p className="adm-intro">{t.intro}</p>
        </div>
        <ExportButton status={status} disabled={total === 0 && !pastEnd} />
      </div>

      <nav aria-label={t.filter_label} className="adm-filter">
        <span className="adm-filter-label" aria-hidden="true">
          {t.filter_label}
        </span>
        <ul>
          {[null, ...STATUSES].map((s) => (
            <li key={s ?? "all"}>
              <Link href={href(s)} prefetch={false} aria-current={s === status ? "page" : undefined}>
                {s ? statusText[s] : t.all}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {rows.length === 0 ? (
        <div className="adm-panel adm-empty" role="status">
          {pastEnd ? (
            <p>
              {t.past_end}{" "}
              <Link href={href(status)} prefetch={false}>
                {t.first_page}
              </Link>
            </p>
          ) : (
            <p>{status ? t.empty_status : t.empty_all}</p>
          )}
        </div>
      ) : (
        <>
          <p className="adm-count" role="status">
            {total === 1 ? t.count_one : fill(t.count_many, { n: total })}
          </p>
          <div className="adm-panel adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">{t.columns.received}</th>
                  <th scope="col">{t.columns.name}</th>
                  <th scope="col">{t.columns.company}</th>
                  <th scope="col">{t.columns.form}</th>
                  <th scope="col">{t.columns.service}</th>
                  <th scope="col">{t.columns.contact}</th>
                  <th scope="col">{t.columns.status}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const name = fullName(r.first_name, r.last_name);
                  return (
                    <tr key={r.id}>
                      <td data-label={t.columns.received} className="adm-nowrap">
                        <time dateTime={r.created_at}>{formatWhen(r.created_at)}</time>
                      </td>
                      <th scope="row" data-label={t.columns.name}>
                        <Link
                          href={`/admin/leads/${r.id}`}
                          prefetch={false}
                          aria-label={fill(t.open, { name })}
                          className="adm-row-link"
                        >
                          {/* bdi: a name in a right-to-left script keeps its own direction. */}
                          <bdi>{name}</bdi>
                        </Link>
                      </th>
                      <td data-label={t.columns.company}>
                        {r.company ? <bdi>{r.company}</bdi> : <span className="adm-none">{t.none}</span>}
                      </td>
                      <td data-label={t.columns.form}>{formText[r.form] ?? r.form}</td>
                      <td data-label={t.columns.service}>{r.service ?? <span className="adm-none">{t.none}</span>}</td>
                      <td data-label={t.columns.contact} className="adm-contact">
                        {r.email && <span>{r.email}</span>}
                        {r.phone && <span>{r.phone}</span>}
                      </td>
                      <td data-label={t.columns.status}>
                        <span className={`adm-status adm-status-${r.status}`}>{statusText[r.status]}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {pages > 1 && (
        <nav aria-label={t.pagination} className="adm-pager">
          {page > 1 ? (
            <Link href={href(status, page - 1)} prefetch={false} className="btn btn-outline" rel="prev">
              {t.previous}
            </Link>
          ) : (
            <span />
          )}
          <span className="adm-pager-at">{fill(t.page_of, { page: Math.min(page, pages), pages })}</span>
          {page < pages ? (
            <Link href={href(status, page + 1)} prefetch={false} className="btn btn-outline" rel="next">
              {t.next}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
