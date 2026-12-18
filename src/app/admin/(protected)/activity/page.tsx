import type { Metadata } from "next";
import Link from "next/link";
import { ActionMark } from "@/components/admin/action-mark";
import { Pager } from "@/components/admin/pager";
import { AdminUnavailable, rpcCode } from "@/lib/admin/access";
import { auditDetail, type AuditDetail } from "@/lib/admin/audit-detail";
import { AUDIT_PAGE, byDay, fill, formatTime, formatWhen, pageParam } from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import { adminText } from "@/lib/admin/text";

export const metadata: Metadata = { title: adminText.activity.title };

const t = adminText.activity;
const actionText = adminText.actions as Record<string, string>;

type Answer = { rows: { at: string; action: string; detail: AuditDetail; lead_id: string | null }[]; total: number };

const href = (page: number) => (page > 1 ? `/admin/activity?page=${page}` : "/admin/activity");

/**
 * /admin/activity, every member (C5): the signed-in person's own log rows, newest first,
 * 50 a page. admin_my_activity returns only rows with the caller's own id (from the
 * signed token, never from the page) and logs the view first.
 */
export default async function ActivityPage({ searchParams }: PageProps<"/admin/activity">) {
  const { supabase } = await requireStaffPage();
  const page = Math.min(pageParam((await searchParams).page), 100_000);
  const { data, error } = await supabase.rpc("admin_my_activity", { p_page: page });
  if (error) throw new AdminUnavailable(rpcCode(error));
  const { rows, total } = data as unknown as Answer;
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE));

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
        <>
          <p className="adm-count" role="status">
            {total === 1 ? t.count_one : fill(t.count_many, { n: total.toLocaleString("en-US") })}
          </p>
          <div className="adm-panel adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">{t.columns.at}</th>
                  <th scope="col">{t.columns.action}</th>
                  <th scope="col">{t.columns.detail}</th>
                  <th scope="col">{t.columns.lead}</th>
                </tr>
              </thead>
              {byDay(rows, (r) => r.at).map((day) => (
                <tbody key={day.key}>
                  <tr className="adm-day-row">
                    <th colSpan={4} scope="rowgroup">
                      {day.head}
                    </th>
                  </tr>
                {day.rows.map((r, i) => (
                  <tr key={`${r.at}-${i}`}>
                    <td data-label={t.columns.at} className="adm-nowrap">
                      <time dateTime={r.at} title={formatWhen(r.at)}>
                        {formatTime(r.at)}
                      </time>
                    </td>
                    <th scope="row" data-label={t.columns.action}>
                      <span className="adm-action">
                        <ActionMark action={r.action} />
                        {actionText[r.action] ?? r.action}
                      </span>
                    </th>
                    <td data-label={t.columns.detail}>{auditDetail(r.action, r.detail)}</td>
                    <td data-label={t.columns.lead}>
                      {r.lead_id ? (
                        <Link href={`/admin/leads/${r.lead_id}`} prefetch={false}>
                          {adminText.audit.open_lead}
                        </Link>
                      ) : null}
                    </td>
                  </tr>
                ))}
                </tbody>
              ))}
            </table>
          </div>
        </>
      )}

      <Pager page={page} pages={pages} href={href} />
    </>
  );
}
