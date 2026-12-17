import { ArrowDown, ArrowUp, ArrowUpDown, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BulkForm } from "@/components/admin/bulk-form";
import { DownloadDialog } from "@/components/admin/owner-dialogs";
import { Pager } from "@/components/admin/pager";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { AdminUnavailable, rpcCode } from "@/lib/admin/access";
import { formatDayShort } from "@/lib/admin/dates";
import { fill, formatWhen, fullName, STATUSES, type LeadStatus } from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import type { LeadsList } from "@/lib/admin/leads-data";
import {
  badDates,
  filtered,
  FORMS,
  leadsArgs,
  leadsHref,
  readLeadsQuery,
  SEARCH_MAX,
  SIZES,
  VIEWS,
  type LeadsQuery,
  type Sort,
} from "@/lib/admin/leads-query";
import { adminText } from "@/lib/admin/text";

export const metadata: Metadata = { title: adminText.leads.title };

const t = adminText.leads;
const statusText = adminText.statuses as Record<LeadStatus, string>;
const formText = adminText.forms as Record<string, string>;
const viewText = t.views as Record<string, string>;
const bulkText = t.bulk;

/**
 * /admin/leads: the daily list (docs/admin-v2-plan.md C4, I). Views, search, filters,
 * sorting and page size live in the address, so a list can be bookmarked and Back works.
 * admin_leads reads one page and logs the view (never the search text).
 */
export default async function LeadsPage({ searchParams }: PageProps<"/admin/leads">) {
  const { supabase, role, codeAt } = await requireStaffPage();
  const owner = role === "owner";
  const params = await searchParams;
  const q = readLeadsQuery(params);
  const wrongDates = badDates(q);
  const bulkDone = params.done === "bulk" ? Number(params.n) : null;
  const deleted = params.done === "deleted" ? Number(params.n) : null;

  let list: LeadsList = { rows: [], total: 0, today: "", people: [], services: [] };
  if (!wrongDates) {
    const { data, error } = await supabase.rpc("admin_leads", leadsArgs(q));
    if (error) throw new AdminUnavailable(rpcCode(error));
    list = data as LeadsList;
  }
  const { rows, total, people, services, by_status: byStatus } = list;
  const pages = Math.max(1, Math.ceil(total / q.size));
  // Past the last page: say so, with a link to the first (the count alone cannot tell).
  const pastEnd = rows.length === 0 && q.page > 1;
  const narrowed = filtered(q);
  const here = leadsHref(q, { page: q.page });
  // The status pills set only the status: the other filters stay, so the drawer opens
  // only for the filters inside it.
  const drawerOpen = Boolean(q.form || q.service || q.person || q.from || q.to);
  const inUse = filtersInUse(q, people);
  const allCount = byStatus ? STATUSES.reduce((n, s) => n + (byStatus[s] ?? 0), 0) : null;

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-title">{t.title}</h1>
          <p className="adm-intro">{t.intro}</p>
        </div>
        {/* C7: exports are the owner's (a reason and a fresh code); staff see no button. */}
        {owner && (
          <DownloadDialog
            kind="leads"
            fields={{
              view: q.view,
              q: q.q,
              status: q.status,
              form: q.form,
              service: q.service,
              person: q.person,
              from: q.from,
              to: q.to,
            }}
            codeAt={codeAt}
            disabled={total === 0 || wrongDates}
            count={total}
          />
        )}
      </div>

      {bulkDone !== null && Number.isInteger(bulkDone) && (
        <p className={params.mail === "failed" ? "adm-done adm-done-warning" : "adm-done"} role="status">
          {bulkDone === 1 ? bulkText.done_one : fill(bulkText.done_many, { n: bulkDone })}
          {/* P3: the leads are saved; the email telling the person was not sent. */}
          {params.mail === "failed" && ` ${bulkText.mail_failed}`}
        </p>
      )}
      {deleted !== null && Number.isInteger(deleted) && deleted > 0 && (
        <p className="adm-done" role="status">
          {deleted === 1 ? t.deleted_one : fill(t.deleted_many, { n: deleted })}
        </p>
      )}

      <nav aria-label={t.views_label} className="adm-filter">
        <ul>
          {VIEWS.map((v) => (
            <li key={v}>
              <Link
                href={leadsHref({ ...q, view: v })}
                prefetch={false}
                aria-current={v === q.view ? "page" : undefined}
              >
                {viewText[v]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {!wrongDates && (
        <nav aria-label={t.status_filter} className="adm-chips">
          <ul>
            <li>
              <StatusChip href={leadsHref({ ...q, status: null })} current={!q.status} n={allCount}>
                {t.status_all}
              </StatusChip>
            </li>
            {STATUSES.map((s) => (
              <li key={s}>
                <StatusChip
                  href={leadsHref({ ...q, status: s })}
                  current={q.status === s}
                  n={byStatus ? (byStatus[s] ?? 0) : null}
                >
                  <span className={`adm-status adm-status-${s}`}>{statusText[s]}</span>
                </StatusChip>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <form method="get" action="/admin/leads" className="adm-panel adm-search" role="search">
        {q.view !== "all" && <input type="hidden" name="view" value={q.view} />}
        {q.sort !== "received" && <input type="hidden" name="sort" value={q.sort} />}
        {q.dir !== "desc" && <input type="hidden" name="dir" value={q.dir} />}
        {q.size !== 20 && <input type="hidden" name="size" value={q.size} />}
        <div className="adm-search-row">
          <Field id="adm-q" label={t.search_label} hint={t.search_hint} className="adm-search-field">
            {(p) => (
              <Input {...p} type="search" name="q" defaultValue={q.q ?? ""} maxLength={SEARCH_MAX} autoComplete="off" placeholder={t.search_placeholder} />
            )}
          </Field>
          <Button type="submit">{t.search}</Button>
        </div>
        <details className="adm-more" open={drawerOpen ? true : undefined}>
          <summary>{t.filters}</summary>
          <div className="adm-filters">
            <Field id="adm-f-status" label={t.status}>
              {(p) => (
                <NativeSelect {...p} name="status" defaultValue={q.status ?? ""}>
                  <option value="">{t.any_status}</option>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {statusText[s]}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field id="adm-f-form" label={t.form}>
              {(p) => (
                <NativeSelect {...p} name="form" defaultValue={q.form ?? ""}>
                  <option value="">{t.any_form}</option>
                  {FORMS.map((f) => (
                    <option key={f} value={f}>
                      {formText[f] ?? f}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field id="adm-f-service" label={t.service}>
              {(p) => (
                <NativeSelect {...p} name="service" defaultValue={q.service ?? ""}>
                  <option value="">{t.any_service}</option>
                  {services.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field id="adm-f-person" label={t.person}>
              {(p) => (
                <NativeSelect {...p} name="person" defaultValue={q.person ?? ""}>
                  <option value="">{t.anyone}</option>
                  <option value="none">{t.nobody}</option>
                  {people.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.name}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field id="adm-f-from" label={t.from} error={wrongDates ? t.bad_dates : undefined}>
              {(p) => <Input {...p} name="from" type="date" defaultValue={q.from ?? ""} />}
            </Field>
            <Field id="adm-f-to" label={t.to}>
              {(p) => (
                <Input {...p} name="to" type="date" defaultValue={q.to ?? ""} aria-invalid={wrongDates || undefined} />
              )}
            </Field>
            <div className="adm-filters-actions">
              <Button type="submit" variant="outline">
                {t.apply}
              </Button>
            </div>
          </div>
        </details>
      </form>

      {inUse.length > 0 && (
        <div className="adm-in-use">
          <p className="adm-in-use-label">{t.in_use}</p>
          <ul>
            {inUse.map((f) => {
              const label = fill(t.in_use_item, { label: f.label, value: f.value });
              return (
                <li key={f.key}>
                  <Link
                    href={leadsHref({ ...q, [f.key]: null })}
                    prefetch={false}
                    className="adm-in-use-item"
                    aria-label={fill(t.remove_filter, { filter: label })}
                  >
                    <bdi>{label}</bdi>
                    <X aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href={leadsHref({ ...q, ...CLEARED })} prefetch={false} className="adm-in-use-clear">
            {t.clear}
          </Link>
        </div>
      )}

      {!wrongDates &&
        (rows.length === 0 ? (
          <div className="adm-panel adm-empty" role="status">
            {pastEnd ? (
              <p>
                {t.past_end}{" "}
                <Link href={leadsHref(q)} prefetch={false}>
                  {t.first_page}
                </Link>
              </p>
            ) : (
              <p>{narrowed ? t.empty_filtered : q.view === "all" ? t.empty_all : t.empty_view}</p>
            )}
          </div>
        ) : (
          <>
            <div className="adm-list-bar">
              <p className="adm-count" role="status">
                {total === 1 ? t.count_one : fill(t.count_many, { n: total.toLocaleString("en-US") })}
              </p>
              <nav aria-label={t.size_label} className="adm-sizes">
                <span aria-hidden="true">{t.size_label}</span>
                {SIZES.map((s) => (
                  <Link
                    key={s}
                    href={leadsHref(q, { size: s })}
                    prefetch={false}
                    aria-current={s === q.size ? "page" : undefined}
                  >
                    {s}
                  </Link>
                ))}
              </nav>
            </div>
            <BulkForm people={people} back={here} owner={owner} codeAt={codeAt}>
              {/* Phones: the table's head is hidden (one card per lead), so sorting and
                  "select all" are here instead. */}
              <div className="adm-phone-tools">
                <label className="adm-choice">
                  <input type="checkbox" data-select-all className="adm-box" />
                  <span>{t.select_page}</span>
                </label>
                <nav aria-label={t.sort_by} className="adm-sorts">
                  <span aria-hidden="true">{t.sort_by}</span>
                  {SORT_COLUMNS.map(([sort, column]) => (
                    <SortLink key={sort} q={q} sort={sort} label={t.columns[column]} />
                  ))}
                </nav>
              </div>
              {/* A box the sticky head can measure: wide enough, the table never scrolls
                  sideways, so its head can stick to the top of the window (admin.css). */}
              <div className="adm-leads-box">
              <div className="adm-panel adm-table-wrap">
                <table className="adm-table adm-leads">
                  <thead>
                    <tr>
                      <th scope="col" className="adm-pick">
                        <input type="checkbox" data-select-all aria-label={t.select_all} className="adm-box" />
                      </th>
                      <SortHead q={q} sort="received" label={t.columns.received} />
                      <SortHead q={q} sort="name" label={t.columns.name} />
                      <th scope="col">{t.columns.contact}</th>
                      <th scope="col">{t.columns.request}</th>
                      <SortHead q={q} sort="person" label={t.columns.person} />
                      <SortHead q={q} sort="follow_up" label={t.columns.follow_up} />
                      <SortHead q={q} sort="status" label={t.columns.status} />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const name = fullName(r.first_name, r.last_name);
                      return (
                        <tr key={r.id}>
                          <td className="adm-pick">
                            <input
                              type="checkbox"
                              name="ids"
                              value={r.id}
                              data-received={formatWhen(r.created_at)}
                              aria-label={fill(t.select_one, { name })}
                              className="adm-box"
                            />
                          </td>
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
                            {r.company && (
                              <span className="adm-sub">
                                <bdi>{r.company}</bdi>
                              </span>
                            )}
                            {r.before && (
                              <span className="adm-before" title={t.before_title}>
                                {t.before}
                                <span className="adm-sr">: {t.before_title}</span>
                              </span>
                            )}
                          </th>
                          <td data-label={t.columns.contact} className="adm-contact">
                            {r.email && <span>{r.email}</span>}
                            {r.phone && <span>{r.phone}</span>}
                          </td>
                          <td data-label={t.columns.request}>
                            {formText[r.form] ?? r.form}
                            {r.service && <span className="adm-sub">{r.service}</span>}
                          </td>
                          <td data-label={t.columns.person}>
                            {r.assignee ? <bdi>{r.assignee}</bdi> : <span className="adm-none">{t.no_one}</span>}
                          </td>
                          <td data-label={t.columns.follow_up} className="adm-nowrap">
                            {r.follow_up_on ? (
                              <>
                                <time dateTime={r.follow_up_on}>{formatDayShort(r.follow_up_on)}</time>
                                {r.due && (
                                  <span className={`adm-due adm-due-${r.due}`}>
                                    {r.due === "today" ? t.due_today : t.overdue}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="adm-none">{t.none}</span>
                            )}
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
              </div>
            </BulkForm>
          </>
        ))}

      <Pager page={q.page} pages={pages} href={(page) => leadsHref(q, { page })} />
    </>
  );
}

/** The filters that "Clear all" removes (the view, sort and size stay). */
const CLEARED = { q: null, status: null, form: null, service: null, person: null, from: null, to: null } as const;

/** Each filter in use, as "Label: value", for the line above the table. */
function filtersInUse(q: LeadsQuery, people: LeadsList["people"]) {
  const out: { key: keyof typeof CLEARED; label: string; value: string }[] = [];
  if (q.q) out.push({ key: "q", label: t.search_label, value: `"${q.q}"` });
  if (q.status) out.push({ key: "status", label: t.status, value: statusText[q.status] });
  if (q.form) out.push({ key: "form", label: t.form, value: formText[q.form] ?? q.form });
  if (q.service) out.push({ key: "service", label: t.service, value: q.service });
  if (q.person) {
    const name = q.person === "none" ? t.nobody : (people.find((m) => m.user_id === q.person)?.name ?? t.anyone);
    out.push({ key: "person", label: t.person, value: name });
  }
  if (q.from) out.push({ key: "from", label: t.from, value: formatDayShort(q.from) });
  if (q.to) out.push({ key: "to", label: t.to, value: formatDayShort(q.to) });
  return out;
}

/** A status pill that filters the list; the number is how many leads it would show. */
function StatusChip({
  href,
  current,
  n,
  children,
}: {
  href: string;
  current: boolean;
  n: number | null;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} prefetch={false} className="adm-chip" aria-current={current ? "page" : undefined}>
      {children}
      {n !== null && (
        <>
          <span className="adm-chip-n" aria-hidden="true">
            {n.toLocaleString("en-US")}
          </span>
          <span className="adm-sr">
            {", "}
            {n === 1 ? t.status_count_one : fill(t.status_count_many, { n: n.toLocaleString("en-US") })}
          </span>
        </>
      )}
    </Link>
  );
}

const SORT_COLUMNS: [Sort, keyof typeof t.columns][] = [
  ["received", "received"],
  ["name", "name"],
  ["person", "person"],
  ["follow_up", "follow_up"],
  ["status", "status"],
];

/** Where a sort link goes: the other way round when active, else the column's natural order. */
function sortTarget(q: LeadsQuery, sort: Sort) {
  const active = q.sort === sort;
  const dir: "asc" | "desc" = active ? (q.dir === "asc" ? "desc" : "asc") : sort === "received" ? "desc" : "asc";
  const Icon = !active ? ArrowUpDown : q.dir === "asc" ? ArrowUp : ArrowDown;
  return { active, href: leadsHref(q, { sort, dir }), Icon };
}

/** The phone layout's sort links. */
function SortLink({ q, sort, label }: { q: LeadsQuery; sort: Sort; label: string }) {
  const { active, href, Icon } = sortTarget(q, sort);
  return (
    <Link href={href} prefetch={false} className="adm-sort" aria-current={active ? "true" : undefined}>
      {label}
      <Icon aria-hidden="true" />
    </Link>
  );
}

/** A column head that sorts the table: the first click uses the column's natural order. */
function SortHead({ q, sort, label }: { q: LeadsQuery; sort: Sort; label: string }) {
  const { active, href, Icon } = sortTarget(q, sort);
  return (
    <th scope="col" aria-sort={active ? (q.dir === "asc" ? "ascending" : "descending") : undefined}>
      <Link href={href} prefetch={false} className="adm-sort" aria-label={fill(t.sort_label, { column: label })}>
        {label}
        <Icon aria-hidden="true" />
      </Link>
    </th>
  );
}
