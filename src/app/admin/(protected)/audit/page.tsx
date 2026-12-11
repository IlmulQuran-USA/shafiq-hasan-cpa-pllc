import type { Metadata } from "next";
import Link from "next/link";
import { Pager } from "@/components/admin/pager";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { AdminUnavailable, rpcCode } from "@/lib/admin/access";
import { auditDetail, type AuditDetail } from "@/lib/admin/audit-detail";
import { AUDIT_PAGE, fill, formatWhen, isUuid, pageParam } from "@/lib/admin/format";
import { requireOwnerPage } from "@/lib/admin/guard";
import { adminText } from "@/lib/admin/text";

export const metadata: Metadata = { title: adminText.audit.title };

const t = adminText.audit;
const actionText = adminText.actions as Record<string, string>;
const ACTIONS = Object.keys(actionText);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

type Row = { at: string; action: string; detail: AuditDetail; lead_id: string | null; staff_name: string | null };
type Chain = { rows: number; first_broken: number | null; intact: boolean; seq: number; head: string };
type Answer = {
  rows: Row[];
  total: number;
  people: { user_id: string; name: string }[];
  chain: Chain | null;
  /** Stage 3: the notes' own chain, checked together with the log's. */
  notes_chain?: Chain | null;
};
type Filters = {
  person: string | null;
  action: string | null;
  lead: string | null;
  from: string | null;
  to: string | null;
};

/** A real calendar day as YYYY-MM-DD (the form's date fields), or nothing. */
function day(v: unknown) {
  if (typeof v !== "string" || !DAY.test(v)) return null;
  const d = new Date(`${v}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

function href(f: Filters, page = 1) {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(f)) if (value) q.set(key, value);
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `/admin/audit?${s}` : "/admin/audit";
}

/**
 * /admin/audit, owners only (C5): every row of the log, newest first, 50 a page, with
 * filters (person, action, lead, dates in Central time). The check of the chain (L1)
 * reads the whole log, so it runs only when the owner asks ("Check the record", ?check=1).
 * admin_audit_log writes its own "viewed the audit log" row first, with the filters, so
 * looking at the log is logged too. A staff member gets the "not found" page.
 */
export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const { supabase } = await requireOwnerPage();
  const params = await searchParams;
  const page = Math.min(pageParam(params.page), 100_000);
  const f: Filters = {
    person: isUuid(params.person) ? params.person : null,
    action: typeof params.action === "string" && ACTIONS.includes(params.action) ? params.action : null,
    lead: isUuid(params.lead) ? params.lead : null,
    from: day(params.from),
    to: day(params.to),
  };
  // Refused before anything is read: nothing to show, nothing logged.
  const badDates = f.from !== null && f.to !== null && f.from > f.to;
  const check = params.check === "1";
  const filtered = Object.values(f).some(Boolean);

  let answer: Answer | null = null;
  if (!badDates) {
    const { data, error } = await supabase.rpc("admin_audit_log", {
      p_page: page,
      p_person: f.person,
      p_action: f.action,
      p_lead: f.lead,
      p_from: f.from,
      p_to: f.to,
      p_check: check,
    });
    if (error) throw new AdminUnavailable(rpcCode(error));
    answer = data as unknown as Answer;
  }
  const rows = answer?.rows ?? [];
  const total = answer?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE));
  const names = new Map((answer?.people ?? []).map((p) => [p.user_id, p.name]));
  const chain = answer?.chain;
  const notes = answer?.notes_chain;

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-title">{t.title}</h1>
          <p className="adm-intro">{t.intro}</p>
        </div>
      </div>

      {chain ? (
        chain.intact ? (
          <div className="adm-chain">
            <p>{fill(t.chain_ok, { n: chain.rows.toLocaleString("en-US") })}</p>
            {/* The head, for the owner to note outside the database (scan finding: a rebuilt chain is
                only visible against a head kept elsewhere; the weekly email does this from Stage 8). */}
            <p className="adm-hash">
              {fill(t.chain_head, { seq: chain.seq.toLocaleString("en-US"), head: chain.head })}
            </p>
          </div>
        ) : (
          <p className="adm-chain adm-chain-broken" role="alert">
            {chain.first_broken !== null ? fill(t.chain_broken, { seq: chain.first_broken }) : t.chain_head_broken}
          </p>
        )
      ) : null}
      {chain &&
        notes &&
        (notes.intact ? (
          <div className="adm-chain">
            <p>{fill(t.notes_ok, { n: notes.rows.toLocaleString("en-US") })}</p>
            {notes.seq > 0 && (
              <p className="adm-hash">
                {fill(t.notes_head, { seq: notes.seq.toLocaleString("en-US"), head: notes.head })}
              </p>
            )}
          </div>
        ) : (
          <p className="adm-chain adm-chain-broken" role="alert">
            {notes.first_broken !== null ? fill(t.notes_broken, { seq: notes.first_broken }) : t.notes_head_broken}
          </p>
        ))}
      {chain
        ? null
        : !badDates && (
            <p className="adm-chain adm-check">
              <Link
                href={`${href(f, page)}${Object.values(f).some(Boolean) || page > 1 ? "&" : "?"}check=1`}
                prefetch={false}
              >
                {t.check}
              </Link>{" "}
              <span>{t.check_hint}</span>
            </p>
          )}

      <form method="get" action="/admin/audit" className="adm-panel adm-filters" aria-label={t.filters}>
        {f.lead && <input type="hidden" name="lead" value={f.lead} />}
        <Field id="adm-f-person" label={t.person}>
          {(p) => (
            <NativeSelect {...p} name="person" defaultValue={f.person ?? ""}>
              <option value="">{t.any_person}</option>
              {[...names].map(([id, n]) => (
                <option key={id} value={id}>
                  {n}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id="adm-f-action" label={t.action}>
          {(p) => (
            <NativeSelect {...p} name="action" defaultValue={f.action ?? ""}>
              <option value="">{t.any_action}</option>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {actionText[a]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id="adm-f-from" label={t.from} error={badDates ? t.bad_dates : undefined}>
          {(p) => <Input {...p} name="from" type="date" defaultValue={f.from ?? ""} />}
        </Field>
        <Field id="adm-f-to" label={t.to}>
          {(p) => <Input {...p} name="to" type="date" defaultValue={f.to ?? ""} aria-invalid={badDates || undefined} />}
        </Field>
        <div className="adm-filters-actions">
          <Button type="submit">{t.apply}</Button>
          {filtered && (
            <Link href="/admin/audit" prefetch={false}>
              {t.clear}
            </Link>
          )}
        </div>
      </form>

      {f.lead && (
        <p className="adm-aside adm-one-lead">
          {t.one_lead}{" "}
          <Link href={href({ ...f, lead: null })} prefetch={false}>
            {t.all_leads}
          </Link>
        </p>
      )}

      {!badDates &&
        (rows.length === 0 ? (
          <div className="adm-panel adm-empty" role="status">
            <p>{filtered ? t.empty_filtered : t.empty}</p>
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
                      <td data-label={t.columns.staff}>
                        {r.staff_name ?? <span className="adm-none">{t.unknown}</span>}
                      </td>
                      <th scope="row" data-label={t.columns.action}>
                        {actionText[r.action] ?? r.action}
                      </th>
                      <td data-label={t.columns.detail}>{auditDetail(r.action, r.detail, names)}</td>
                      <td data-label={t.columns.lead}>
                        {r.lead_id ? (
                          <span className="adm-lead-links">
                            <Link href={`/admin/leads/${r.lead_id}`} prefetch={false}>
                              {t.open_lead}
                            </Link>
                            {r.lead_id !== f.lead && (
                              <Link href={href({ ...f, lead: r.lead_id })} prefetch={false}>
                                {t.this_lead}
                              </Link>
                            )}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ))}

      <Pager page={page} pages={pages} href={(p) => href(f, p)} />
    </>
  );
}
