import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LeadForm } from "@/components/admin/lead-form";
import { AdminUnavailable, rpcCode } from "@/lib/admin/access";
import { fill, formatWhen, fullName, isUuid, type LeadStatus } from "@/lib/admin/format";
import type { Database, Json } from "@/lib/supabase/database.types";
import { requireStaffPage } from "@/lib/admin/guard";
import { adminText } from "@/lib/admin/text";

export const metadata: Metadata = { title: adminText.lead.details };

const t = adminText.lead;
const formText = adminText.forms as Record<string, string>;
const statusText = adminText.statuses as Record<LeadStatus, string>;
const actionText = adminText.actions as Record<string, string>;

type Detail = { from?: string; to?: string } | null;
type HistoryRow = { at: string; action: string; detail: Json; staff_name: string | null };
/** What admin_get_lead returns: the lead and its newest 100 history rows, or null. */
type LeadWithHistory = { lead: Database["public"]["Tables"]["leads"]["Row"]; history: HistoryRow[] } | null;

/**
 * A lead's email as a mailto: link only when it cannot add headers (?bcc=, &body=). The
 * public forms refuse these characters since Phase 6 (src/lib/forms/schema.ts); this
 * still guards rows stored before that.
 */
const PLAIN_EMAIL = /^[^\s@?&=%#]+@[^\s@?&=%#]+$/;

/**
 * /admin/leads/[id]: one lead in full, its status and staff note, and its history.
 * admin_get_lead returns the lead with its history and logs the view, in one transaction.
 */
export default async function LeadPage({ params, searchParams }: PageProps<"/admin/leads/[id]">) {
  const { supabase } = await requireStaffPage();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const saved = (await searchParams).saved === "1";

  const got = await supabase.rpc("admin_get_lead", { p_id: id });
  if (got.error) throw new AdminUnavailable(rpcCode(got.error));
  const found = got.data as LeadWithHistory;
  if (!found) notFound();
  const row = found.lead;
  const history = found.history ?? [];

  const name = fullName(row.first_name, row.last_name);
  const none = <span className="adm-none">{t.none}</span>;
  const fields: [string, React.ReactNode][] = [
    [t.fields.form, formText[row.form] ?? row.form],
    [t.fields.first_name, row.first_name],
    [t.fields.last_name, row.last_name ?? none],
    [t.fields.company, row.company ?? none],
    [
      t.fields.email,
      row.email ? PLAIN_EMAIL.test(row.email) ? <a href={`mailto:${row.email}`}>{row.email}</a> : row.email : none,
    ],
    [t.fields.phone, row.phone ? <a href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}>{row.phone}</a> : none],
    [t.fields.preferred_contact, row.preferred_contact ?? none],
    [t.fields.industry, row.industry ?? none],
    [t.fields.service, row.service ?? none],
    [t.fields.best_time, row.best_time ?? none],
    [t.fields.heard_from, row.heard_from ?? none],
    [t.fields.wants_updates, row.wants_updates ? t.yes : t.no],
  ];

  const [titleBefore, titleAfter = ""] = t.title.split("{name}");
  return (
    <>
      <p className="adm-back">
        <Link href="/admin/leads" prefetch={false}>
          {t.back}
        </Link>
      </p>
      <div className="adm-page-head">
        <div>
          {/* bdi: a name in a right-to-left script keeps its own direction. */}
          <h1 className="adm-title">
            {titleBefore}
            <bdi>{name}</bdi>
            {titleAfter}
          </h1>
          <p className="adm-intro">
            {t.received} <time dateTime={row.created_at}>{formatWhen(row.created_at)}</time>
          </p>
        </div>
        <span className={`adm-status adm-status-${row.status}`}>{statusText[row.status]}</span>
      </div>

      <div className="adm-lead">
        <section className="adm-panel" aria-labelledby="adm-details">
          <h2 id="adm-details" className="adm-h2">
            {t.details}
          </h2>
          <dl className="adm-fields">
            {fields.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <bdi>{value}</bdi>
                </dd>
              </div>
            ))}
          </dl>
          <h3 className="adm-h3">{t.fields.message}</h3>
          {row.message ? (
            <p className="adm-message" dir="auto">
              {row.message}
            </p>
          ) : (
            <p>{none}</p>
          )}
        </section>

        <div className="adm-side">
          <section className="adm-panel" aria-labelledby="adm-manage">
            <h2 id="adm-manage" className="adm-h2">
              {t.manage}
            </h2>
            <LeadForm id={row.id} status={row.status} note={row.staff_note ?? ""} saved={saved} />
          </section>

          <section className="adm-panel" aria-labelledby="adm-history">
            <h2 id="adm-history" className="adm-h2">
              {t.history}
            </h2>
            {history.length === 0 ? (
              <p className="adm-none">{t.history_empty}</p>
            ) : (
              <ol className="adm-history">
                {history.map((h, i) => {
                  const d = h.detail as Detail;
                  const change =
                    h.action === "status_changed" && d?.from && d?.to
                      ? ` (${fill(adminText.audit.status_detail, {
                          from: statusText[d.from as LeadStatus] ?? d.from,
                          to: statusText[d.to as LeadStatus] ?? d.to,
                        })})`
                      : "";
                  return (
                    <li key={`${h.at}-${i}`}>
                      <span className="adm-history-what">{(actionText[h.action] ?? h.action) + change}</span>
                      <span className="adm-history-meta">
                        <time dateTime={h.at}>{formatWhen(h.at)}</time>{" "}
                        {h.staff_name ? fill(t.history_by, { name: h.staff_name }) : t.history_unknown}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
