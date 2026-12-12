import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BarChart, type Bar } from "@/components/admin/charts/bar-chart";
import { ChartPanel } from "@/components/admin/charts/chart-panel";
import { LineChart, type Point } from "@/components/admin/charts/line-chart";
import { AdminUnavailable, rpcCode } from "@/lib/admin/access";
import {
  NOT_GIVEN,
  RANGES,
  dashArgs,
  dashDates,
  dashHref,
  firstContact,
  formatHours,
  isFiltered,
  leadsBetween,
  leadsForFilter,
  leadsWithStatus,
  periods,
  readDashQuery,
  type AttentionList,
  type DashAnswer,
  type DashQuery,
  type Keyed,
  type Period,
} from "@/lib/admin/dashboard";
import { formatDay, formatDayShort } from "@/lib/admin/dates";
import { fill, formatWhen, isStatus } from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import { DEFAULT_QUERY, leadsHref } from "@/lib/admin/leads-query";
import { homeTarget } from "@/lib/admin/routing";
import { adminText } from "@/lib/admin/text";

export const metadata: Metadata = { title: adminText.dashboard.title };

const t = adminText.dashboard;
const c = t.charts;
const n = (v: number) => v.toLocaleString("en-US");
const PLURAL = new Intl.PluralRules("en-US");
const unit = (kind: "lead" | "visit" | "person", v: number) =>
  fill(c.units[`${kind}_${PLURAL.select(v) === "one" ? "one" : "other"}`], { n: n(v) });
const MONTH = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", year: "numeric" });
const MONTH_SHORT = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short" });
const noWeekday = (s: string) => s.replace(/^\w+, /, "");

/** A period's name ("Mon, Dec 14", "Week of Dec 7", "Dec 2026") and its axis text. */
function periodName(p: Period) {
  if (p.unit === "month") return MONTH.format(new Date(`${p.key}-15T12:00:00Z`));
  const day = formatDayShort(p.key);
  return p.unit === "week" ? `${c.periods.week} ${noWeekday(day)}` : day;
}
const periodShort = (p: Period) =>
  p.unit === "month" ? MONTH_SHORT.format(new Date(`${p.key}-15T12:00:00Z`)) : noWeekday(formatDayShort(p.key));

/** The chart's label for screen readers: its title, the total and the highest value. */
function summary(title: string, rows: { name: string; value: number }[]) {
  const total = rows.reduce((s, r) => s + r.value, 0);
  if (total === 0) return fill(c.summary_empty, { title });
  const top = rows.reduce((x, y) => (y.value > x.value ? y : x));
  return fill(c.summary, { title, total: n(total), top: top.name, n: n(top.value) });
}

/**
 * /admin, every member (F): the Dashboard (docs/admin-v2-plan.md C11, H, I, L5, L9).
 * admin_dashboard checks the sign-in rule again and logs the view (view_dashboard)
 * before it answers; the per-person table comes only to the owner. Office time is
 * computed here (business-time.ts). The charts are server-rendered SVG with no script,
 * and each bar or point links to its filtered table. An old link to the list
 * (/admin?status=new&page=2) still goes to the leads (the proxy answers it first; this
 * is the same rule for a request the proxy let through).
 */
export default async function Dashboard({ searchParams }: PageProps<"/admin">) {
  const params = await searchParams;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (typeof value === "string") search.set(key, value);
  const { supabase, role } = await requireStaffPage();
  const old = homeTarget("/admin", search);
  if (old) redirect(old);
  const q = readDashQuery(params);
  const d = dashDates(q);
  const { data, error } = await supabase.rpc("admin_dashboard", dashArgs(q, d));
  if (error) throw new AdminUnavailable(rpcCode(error));
  const a = data as unknown as DashAnswer;

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-title">{t.title}</h1>
          <p className="adm-intro">{fill(t.week_note, { from: formatDay(d.weekStart), to: formatDay(d.weekEnd) })}</p>
        </div>
      </div>

      {!a.any_leads ? (
        <div className="adm-panel adm-empty" role="status">
          <p>{t.empty}</p>
        </div>
      ) : (
        <>
          <Cards a={a} />
          <div className="adm-dash-row">
            <Attention a={a} />
            <div className="adm-dash-side">
              <FirstContact a={a} />
              <Mine a={a} />
            </div>
          </div>
          <Charts a={a} q={q} from={d.from} />
          {role === "owner" && a.people && <People people={a.people} />}
          <Recent a={a} q={q} from={d.from} />
        </>
      )}
    </>
  );
}

function Cards({ a }: { a: DashAnswer }) {
  const keys = ["new", "contacted", "booked", "closed", "spam", "total"] as const;
  return (
    <section aria-labelledby="adm-d-cards">
      <h2 id="adm-d-cards" className="adm-sr">
        {t.cards.label}
      </h2>
      <dl className="adm-stats adm-stats-6">
        {keys.map((k) => (
          <div key={k} className="adm-panel adm-stat">
            <dt>{t.cards[k]}</dt>
            <dd className="adm-stat-value">{n(a.cards.this[k])}</dd>
            <dd className="adm-stat-hint">
              {k === "closed"
                ? fill(t.cards.clients, { n: n(a.cards.this.clients), last: n(a.cards.last.closed) })
                : fill(k === "total" ? t.cards.total_hint : t.cards.last_week, { n: n(a.cards.last[k]) })}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

type Item = AttentionList["items"][number];

function AttentionBlock(props: {
  id: string;
  title: string;
  hint?: string;
  list: AttentionList;
  all: string;
  meta: (i: Item) => string;
}) {
  const { id, title, hint, list, all, meta } = props;
  return (
    <section aria-labelledby={id} className="adm-attn">
      <h3 id={id} className="adm-attn-title">
        {title} <span className="adm-attn-count">{n(list.count)}</span>
      </h3>
      {hint && <p className="adm-note">{hint}</p>}
      {list.count === 0 ? (
        <p className="adm-none">{t.attention.none}</p>
      ) : (
        <>
          <ul className="adm-attn-list">
            {list.items.map((i) => (
              <li key={i.id}>
                <Link href={`/admin/leads/${i.id}`} prefetch={false}>
                  {i.name}
                </Link>
                <span className="adm-note">{meta(i)}</span>
              </li>
            ))}
          </ul>
          {list.count > list.items.length && (
            <Link href={all} prefetch={false} className="adm-attn-all">
              {fill(t.attention.see_all, { n: n(list.count) })}
            </Link>
          )}
        </>
      )}
    </section>
  );
}

function Attention({ a }: { a: DashAnswer }) {
  const received = (i: Item) => fill(t.attention.received, { when: formatWhen(i.at!) });
  return (
    <section aria-labelledby="adm-d-attn" className="adm-panel adm-dash-attn">
      <h2 id="adm-d-attn" className="adm-h2">
        {t.attention.title}
      </h2>
      <AttentionBlock
        id="adm-d-late"
        title={t.attention.new_late}
        hint={t.attention.new_late_hint}
        list={a.attention.new_late}
        all={leadsHref(DEFAULT_QUERY, { status: "new", sort: "received", dir: "asc" })}
        meta={received}
      />
      <AttentionBlock
        id="adm-d-overdue"
        title={t.attention.overdue}
        list={a.attention.overdue}
        all={leadsHref(DEFAULT_QUERY, { view: "overdue" })}
        meta={(i) => `${fill(t.attention.due, { day: formatDay(i.on!) })} · ${i.person ?? t.attention.nobody}`}
      />
      <AttentionBlock
        id="adm-d-unassigned"
        title={t.attention.unassigned}
        list={a.attention.unassigned}
        all={leadsHref(DEFAULT_QUERY, { view: "unassigned" })}
        meta={received}
      />
    </section>
  );
}

function FirstContact({ a }: { a: DashAnswer }) {
  const f = firstContact(a.first_contact);
  return (
    <section aria-labelledby="adm-d-first" className="adm-panel">
      <h2 id="adm-d-first" className="adm-h2">
        {t.first_contact.title}
      </h2>
      <dl className="adm-pairs">
        {(["this", "last"] as const).map((w) => {
          const m = f[w].median;
          return (
            <div key={w}>
              <dt>{t.first_contact[w]}</dt>
              <dd className="adm-pair-value">
                {m === null ? t.first_contact.none : fill(t.first_contact.hours, { n: formatHours(m) })}
              </dd>
              <dd className="adm-note">
                {fill(t.first_contact.count, { contacted: n(f[w].contacted), total: n(f[w].total) })}
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="adm-note">{t.first_contact.hint}</p>
    </section>
  );
}

function Mine({ a }: { a: DashAnswer }) {
  return (
    <section aria-labelledby="adm-d-mine" className="adm-panel">
      <h2 id="adm-d-mine" className="adm-h2">
        {t.mine.title}
      </h2>
      <dl className="adm-pairs">
        {(["open", "overdue", "due_today"] as const).map((k) => (
          <div key={k}>
            <dt>{t.mine[k]}</dt>
            <dd className="adm-pair-value">{n(a.mine[k])}</dd>
          </div>
        ))}
        <div>
          <dt>{t.mine.contacts}</dt>
          <dd className="adm-pair-value">{n(a.mine.contacts_this)}</dd>
          <dd className="adm-note">{fill(t.mine.contacts_hint, { n: n(a.mine.contacts_last) })}</dd>
        </div>
      </dl>
    </section>
  );
}

/** A keyed count's name: the option's own text, or "Not given". */
const keyName = (k: Keyed) => k.key ?? c.not_given;

function Charts({ a, q, from }: { a: DashAnswer; q: DashQuery; from: string }) {
  const ps = periods(a.days, q.range);
  const periodHead = c.periods[ps[0]?.unit ?? "day"];
  const point = (p: Period, value: number, label: string, linked = true): Point => ({
    key: p.key,
    short: periodShort(p),
    value,
    href: linked ? leadsBetween(p.from, p.to) : undefined,
    label: `${periodName(p)}: ${label}`,
  });
  const leadPoints = ps.map((p) => point(p, p.leads, unit("lead", p.leads)));
  const visitPoints = ps.map((p) =>
    point(p, p.visits, `${unit("visit", p.visits)}, ${unit("person", p.people)}, ${unit("lead", p.leads)}`),
  );
  const peoplePoints = ps.map((p) => point(p, p.people, unit("person", p.people), false));
  const named = (value: (p: Period) => number) => ps.map((p) => ({ name: periodName(p), value: value(p) }));
  const totals = ps.reduce((s, p) => ({ leads: s.leads + p.leads, visits: s.visits + p.visits }), {
    leads: 0,
    visits: 0,
  });

  const keyed = (list: Keyed[], prefix: string, name: (k: Keyed) => string, href: (k: Keyed) => string): Bar[] =>
    list.map((k) => ({
      key: `${prefix}-${k.key ?? NOT_GIVEN}`,
      name: name(k),
      value: k.count,
      href: href(k),
      label: `${name(k)}: ${unit("lead", k.count)}`,
    }));
  const only = (change: Partial<DashQuery>) => dashHref(q, { form: null, service: null, heard: null, ...change });
  const forms = keyed(
    a.by_form,
    "form",
    (k) => adminText.forms[k.key as keyof typeof adminText.forms] ?? keyName(k),
    (k) => only({ form: k.key as DashQuery["form"] }),
  );
  const statuses = keyed(
    a.by_status,
    "status",
    (k) => adminText.statuses[k.key as keyof typeof adminText.statuses] ?? keyName(k),
    (k) => (isStatus(k.key) ? leadsWithStatus(k.key, from, a.today) : "/admin/leads"),
  );
  const services = keyed(a.by_service, "service", keyName, (k) => only({ service: k.key ?? NOT_GIVEN }));
  const heard = keyed(a.by_heard, "heard", keyName, (k) => only({ heard: k.key ?? NOT_GIVEN }));

  const bars = (id: string, title: string, column: string, list: Bar[]) => (
    <ChartPanel
      id={id}
      title={title}
      showTable={c.show_table}
      table={{
        caption: title,
        head: [column, c.leads.series],
        rows: list.map((b) => ({ key: b.key, cells: [b.name, n(b.value)] })),
      }}
    >
      {list.length === 0 ? (
        <p className="adm-none">{c.empty}</p>
      ) : (
        <BarChart bars={list} summary={summary(title, list)} />
      )}
    </ChartPanel>
  );
  const timeRows = (cells: (p: Period) => string[]) =>
    ps.map((p) => ({ key: p.key, cells: [periodName(p), ...cells(p)] }));
  const per100 =
    totals.visits > 0
      ? fill(c.conversion.per100, {
          n: ((totals.leads / totals.visits) * 100).toLocaleString("en-US", { maximumFractionDigits: 1 }),
        })
      : c.conversion.per100_none;

  return (
    <section aria-labelledby="adm-d-charts" className="adm-dash-charts">
      <h2 id="adm-d-charts" className="adm-h2">
        {c.title}
      </h2>
      <nav aria-label={c.ranges_label} className="adm-filter">
        <ul>
          {RANGES.map((r) => (
            <li key={r}>
              <Link
                href={dashHref({ ...q, range: r })}
                prefetch={false}
                aria-current={r === q.range ? "page" : undefined}
              >
                {c.ranges[String(r) as keyof typeof c.ranges]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="adm-count">{fill(c.range_note, { from: formatDay(from), to: formatDay(a.today) })}</p>
      <div className="adm-chart-cols">
        <ChartPanel
          id="adm-c-leads"
          title={c.leads.title}
          showTable={c.show_table}
          table={{ caption: c.leads.title, head: [periodHead, c.leads.series], rows: timeRows((p) => [n(p.leads)]) }}
        >
          <LineChart
            series={[{ key: "leads", name: c.leads.series, points: leadPoints }]}
            summary={summary(
              c.leads.title,
              named((p) => p.leads),
            )}
          />
        </ChartPanel>
        {bars("adm-c-form", c.form.title, c.form.column, forms)}
        {bars("adm-c-status", c.status.title, c.status.column, statuses)}
        {bars("adm-c-service", c.service.title, c.service.column, services)}
        {bars("adm-c-heard", c.heard.title, c.heard.column, heard)}
        <ChartPanel
          id="adm-c-visitors"
          title={c.visitors.title}
          showTable={c.show_table}
          table={{
            caption: c.visitors.title,
            head: [periodHead, c.visitors.visits, c.visitors.people],
            rows: timeRows((p) => [n(p.visits), n(p.people)]),
          }}
        >
          <LineChart
            legend
            series={[
              { key: "visits", name: c.visitors.visits, points: visitPoints },
              { key: "people", name: c.visitors.people, points: peoplePoints },
            ]}
            summary={summary(
              c.visitors.title,
              named((p) => p.visits),
            )}
          />
        </ChartPanel>
        <ChartPanel
          id="adm-c-conversion"
          title={c.conversion.title}
          note={per100}
          showTable={c.show_table}
          table={{
            caption: c.conversion.title,
            head: [periodHead, c.conversion.visits, c.conversion.leads],
            rows: timeRows((p) => [n(p.visits), n(p.leads)]),
          }}
        >
          {/* Two measures of different scale: two aligned charts, each with its own axis. */}
          <p className="adm-chart-series">{c.conversion.visits}</p>
          <LineChart
            series={[{ key: "visits", name: c.conversion.visits, points: visitPoints }]}
            summary={summary(
              `${c.conversion.title}: ${c.conversion.visits}`,
              named((p) => p.visits),
            )}
          />
          <p className="adm-chart-series">{c.conversion.leads}</p>
          <LineChart
            series={[{ key: "leads", name: c.conversion.leads, points: leadPoints }]}
            summary={summary(
              `${c.conversion.title}: ${c.conversion.leads}`,
              named((p) => p.leads),
            )}
          />
        </ChartPanel>
      </div>
    </section>
  );
}

function People({ people }: { people: NonNullable<DashAnswer["people"]> }) {
  const p = t.people;
  return (
    <section aria-labelledby="adm-d-people" className="adm-dash-section">
      <h2 id="adm-d-people" className="adm-h2">
        {p.title}
      </h2>
      <p className="adm-count">{p.intro}</p>
      <div className="adm-panel adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th scope="col">{p.name}</th>
              <th scope="col" className="adm-num">
                {p.open}
              </th>
              <th scope="col" className="adm-num">
                {p.overdue}
              </th>
              <th scope="col" className="adm-num">
                {p.due_today}
              </th>
            </tr>
          </thead>
          <tbody>
            {people.map((m) => (
              <tr key={m.id}>
                <th scope="row" data-label={p.name}>
                  <Link href={leadsHref(DEFAULT_QUERY, { person: m.id })} prefetch={false}>
                    {m.name}
                  </Link>
                </th>
                <td data-label={p.open} className="adm-num">
                  {n(m.open)}
                </td>
                <td data-label={p.overdue} className="adm-num">
                  {n(m.overdue)}
                </td>
                <td data-label={p.due_today} className="adm-num">
                  {n(m.due_today)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Recent({ a, q, from }: { a: DashAnswer; q: DashQuery; from: string }) {
  const r = t.recent;
  const shown = (v: string) => (v === NOT_GIVEN ? c.not_given : v);
  const filters = [
    q.form ? { key: "form" as const, name: adminText.forms[q.form] } : null,
    q.service ? { key: "service" as const, name: shown(q.service) } : null,
    q.heard ? { key: "heard" as const, name: shown(q.heard) } : null,
  ].filter((f) => f !== null);
  const filterText = filters.map((f) => f.name).join(", ");
  const all = leadsForFilter(q, from, a.today);
  const caption = isFiltered(q)
    ? fill(r.caption_filtered, { shown: n(a.recent.length), total: n(a.recent_total), filter: filterText })
    : r.caption;

  return (
    <section aria-labelledby="adm-d-recent" id="recent" className="adm-dash-section">
      <h2 id="adm-d-recent" className="adm-h2">
        {r.title}
      </h2>
      {isFiltered(q) && (
        <div className="adm-chips">
          <span className="adm-filter-label">{r.filter_label}</span>
          {filters.map((f) => (
            <Link
              key={f.key}
              href={dashHref(q, { [f.key]: null })}
              prefetch={false}
              className="adm-chip"
              aria-label={fill(r.remove, { filter: f.name })}
            >
              {f.name}
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </Link>
          ))}
          {all && (
            <Link href={all} prefetch={false} className="adm-chips-all">
              {r.see_all}
            </Link>
          )}
        </div>
      )}
      {isFiltered(q) && <p className="adm-count">{caption}</p>}
      {a.recent.length === 0 ? (
        <div className="adm-panel adm-empty" role="status">
          <p>{r.none}</p>
        </div>
      ) : (
        <div className="adm-panel adm-table-wrap">
          <table className="adm-table">
            <caption className="adm-sr">{caption}</caption>
            <thead>
              <tr>
                <th scope="col">{r.name}</th>
                <th scope="col">{r.received}</th>
                <th scope="col">{r.form}</th>
                <th scope="col">{r.status}</th>
                <th scope="col">{r.person}</th>
              </tr>
            </thead>
            <tbody>
              {a.recent.map((l) => (
                <tr key={l.id}>
                  <th scope="row" data-label={r.name}>
                    <Link href={`/admin/leads/${l.id}`} prefetch={false}>
                      {l.name}
                    </Link>
                  </th>
                  <td data-label={r.received} className="adm-nowrap">
                    <time dateTime={l.at}>{formatWhen(l.at)}</time>
                  </td>
                  <td data-label={r.form}>{adminText.forms[l.form]}</td>
                  <td data-label={r.status}>
                    <span className={`adm-status adm-status-${l.status}`}>{adminText.statuses[l.status]}</span>
                  </td>
                  <td data-label={r.person}>{l.person ?? r.nobody}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
