import type { Metadata } from "next";
import Link from "next/link";
import { AdminUnavailable, rpcCode } from "@/lib/admin/access";
import { auditDetail, type AuditDetail } from "@/lib/admin/audit-detail";
import { AUDIT_PAGE, fill, formatWhen, pageParam } from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import { adminText } from "@/lib/admin/text";

export const metadata: Metadata = { title: adminText.audit.title };

const t = adminText.audit;
const actionText = adminText.actions as Record<string, string>;

const href = (page: number) => (page > 1 ? `/admin/audit?page=${page}` : "/admin/audit");

/**
 * /admin/audit: the audit log, newest first, 50 a page, read only. admin_audit writes
 * its own "viewed the audit log" row first, so looking at the log is logged too.
 */
export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const { supabase } = await requireStaffPage();
  const page = pageParam((await searchParams).page);
  const { data, error } = await supabase.rpc("admin_audit", { p_page: page });
  if (error) throw new AdminUnavailable(rpcCode(error));
  const rows = data ?? [];
  const total = rows[0]?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE));
  const pagerText = adminText.leads;

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-title">{t.title}</h1>
          <p className="adm-intro">{t.intro}</p>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="adm-panel adm-empty" role="status">
          <p>{t.empty}</p>
        </div>
      ) : (
        <div className="adm-panel adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th scope="col">{t.columns.at}</th>
                <th scope="col">{t.columns.staff}</th>
                <th scope="col">{t.columns.action}</th>
                <th scope="col">{t.columns.detail}</th>
                <th scope="col">{t.columns.lead}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.at}-${i}`}>
                  <td data-label={t.columns.at} className="adm-nowrap">
                    <time dateTime={r.at}>{formatWhen(r.at)}</time>
                  </td>
                  <td data-label={t.columns.staff}>{r.staff_name ?? <span className="adm-none">{t.unknown}</span>}</td>
                  <th scope="row" data-label={t.columns.action}>
                    {actionText[r.action] ?? r.action}
                  </th>
                  <td data-label={t.columns.detail}>{auditDetail(r.action, r.detail as AuditDetail)}</td>
                  <td data-label={t.columns.lead}>
                    {r.lead_id ? (
                      <Link href={`/admin/leads/${r.lead_id}`} prefetch={false}>
                        {t.open_lead}
                      </Link>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav aria-label={pagerText.pagination} className="adm-pager">
          {page > 1 ? (
            <Link href={href(page - 1)} prefetch={false} className="btn btn-outline" rel="prev">
              {pagerText.previous}
            </Link>
          ) : (
            <span />
          )}
          <span className="adm-pager-at">{fill(pagerText.page_of, { page: Math.min(page, pages), pages })}</span>
          {page < pages ? (
            <Link href={href(page + 1)} prefetch={false} className="btn btn-outline" rel="next">
              {pagerText.next}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
