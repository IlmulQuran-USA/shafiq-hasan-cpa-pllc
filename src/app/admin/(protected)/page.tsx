import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AreaChart, type Point } from "@/components/admin/charts/area-chart";
import { BarChart, type Bar } from "@/components/admin/charts/bar-chart";
import { Card, ChartPanel } from "@/components/admin/charts/chart-panel";
import { ColumnChart } from "@/components/admin/charts/column-chart";
import { DashIcon, type DashIconName } from "@/components/admin/charts/dash-icons";
import { DonutChart } from "@/components/admin/charts/donut-chart";
import { RemoveMark } from "@/components/admin/charts/remove-mark";
import site from "../../../../content/site.json";
import { AdminUnavailable, rpcCode } from "@/lib/admin/access";
import { labelEvery, percent } from "@/lib/admin/chart-scale";
import {
  NOT_GIVEN,
  RANGES,
  categoryTone,
  countChange,
  dashArgs,
  dashDates,
  dashHref,
  firstContact,
  formatHours,
  hoursChange,
  isFiltered,
  leadsBetween,
  leadsForFilter,
  leadsWithStatus,
  periods,
  readDashQuery,
  type AttentionList,
  type DashAnswer,
  type DashQuery,
  type Direction,
  type Keyed,
  type Period,
} from "@/lib/admin/dashboard";
import { formatDay, formatDayShort } from "@/lib/admin/dates";
import { fill, formatWhen } from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import { DEFAULT_QUERY, leadsHref } from "@/lib/admin/leads-query";
import { homeTarget } from "@/lib/admin/routing";
import { adminText } from "@/lib/admin/text";
import { counterOn } from "@/lib/visits/hosts";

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

/** The lead statuses in the order the Status overview lists them (each has its color class, adm-tone-st-*). */
const STATUSES = ["new", "contacted", "booked", "closed", "spam"] as const;
const FORMS = ["contact", "home", "callback"] as const;
const SERVICES = site.forms.labels.service_options;
const HEARD = site.forms.labels.heard_about_options;

/** A period's name ("Mon, Dec 14", "Week of Dec 7", "Dec 2026") and its axis text. */
function periodName(p: Period) {
  if (p.unit === "month") return MONTH.format(new Date(`${p.key}-15T12:00:00Z`));
  const day = formatDayShort(p.key);
  return p.unit === "week" ? `${c.periods.week} ${noWeekday(day)}` : day;
}
const periodShort = (p: Period) =>
  p.unit === "month" ? MONTH_SHORT.format(new Date(`${p.key}-15T12:00:00Z`)) : noWeekday(formatDayShort(p.key));

/**
 * A period's name in a chart's table, as a link to its leads: the same place its column or
 * point opens, as a full-size target (a column of 30 days is narrow on a phone).
 */
function PeriodLink({ p }: { p: Period }) {
  return (
    <Link href={leadsBetween(p.from, p.to)} prefetch={false}>
      {periodName(p)}
    </Link>
  );
}

/** The chart's label for screen readers: its title, the total and the highest value. */
function summary(title: string, rows: { name: string; value: number }[]) {
  const total = rows.reduce((s, r) => s + r.value, 0);
  if (total === 0) return fill(c.summary_empty, { title });
  const top = rows.reduce((x, y) => (y.value > x.value ? y : x));
  return fill(c.summary, { title, total: n(total), top: top.name, n: n(top.value) });
}

/**
 * /admin, every member (F): the Dashboard (docs/admin-v2-plan.md C11, H, I, L5, L9; its
 * look in DESIGN.md section 14). admin_dashboard checks the sign-in rule again and logs
 * the view (view_dashboard) before it answers; the per-person numbers come only to the
 * owner. Office time is computed here (business-time.ts). Every chart is drawn on the
 * server and reads without JavaScript; each column, bar, slice or row opens its leads.
 * An old link to the list (/admin?status=new&page=2) still goes to the leads (the proxy
 * answers it first; this is the same rule for a request the proxy let through).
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
  const week = { from: d.weekStart, to: d.weekEnd };

  return (
    <div className="adm-dash">
      <div className="adm-page-head adm-dash-head">
        <div>
          <h1 className="adm-title">{t.title}</h1>
          <p className="adm-intro">{fill(t.week_note, { from: formatDay(d.weekStart), to: formatDay(d.weekEnd) })}</p>
        </div>
        {a.any_leads && (
          <nav aria-label={c.ranges_label} className="adm-filter adm-segmented">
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
        )}
      </div>

      {!a.any_leads ? (
        <div className="adm-dash-card adm-empty" role="status">
          <p>{t.empty}</p>
        </div>
      ) : (
        <>
          <p className="adm-count">{fill(c.range_note, { from: formatDay(d.from), to: formatDay(a.today) })}</p>
          <Metrics a={a} week={week} />
          <div className="adm-dash-grid adm-dash-main">
            <LeadsOverTime a={a} q={q} />
            <div className="adm-dash-stack">
              <StatusOverview a={a} from={d.from} />
              <Attention a={a} />
            </div>
          </div>
          <Categories a={a} q={q} />
          {counterOn() ? (
            <Visitors a={a} q={q} />
          ) : (
            <Card id="adm-d-visitors" title={c.visitors.title} className="adm-dash-off">
              <p className="adm-card-text">{c.visitors.off}</p>
            </Card>
          )}
          {/* Per person is the owner's only: staff see the other two side by side. */}
          <div className={`adm-dash-grid ${role === "owner" && a.people ? "adm-dash-three" : "adm-dash-two"}`}>
            <FirstContact a={a} />
            <Mine a={a} />
            {role === "owner" && a.people && <People people={a.people} />}
          </div>
          <Recent a={a} q={q} from={d.from} />
        </>
      )}
    </div>
  );
}

/* ── Metric cards (4.1, L5) ─────────────────────────────────────────────────── */

function Change({ dir, text }: { dir: Direction; text: string }) {
  return (
    <dd className="adm-metric-change">
      <DashIcon name={dir} size={18} />
      {text}
    </dd>
  );
}

function Metrics({ a, week }: { a: DashAnswer; week: { from: string; to: string } }) {
  const f = firstContact(a.first_contact);
  const counted = (k: "new" | "contacted" | "booked" | "closed" | "total") => {
    const ch = countChange(a.cards.this[k], a.cards.last[k]);
    return {
      dir: ch.dir,
      text: ch.dir === "same" ? t.cards.same : fill(t.cards[ch.dir === "up" ? "more" : "fewer"], { n: n(ch.n) }),
    };
  };
  const hours = hoursChange(f.this.median, f.last.median);
  const cards: {
    key: string;
    icon: DashIconName;
    tone: string;
    value: string;
    help: string;
    change: { dir: Direction; text: string };
    href: string;
  }[] = [
    ...(["new", "contacted", "booked", "closed"] as const).map((k) => ({
      key: k,
      icon: k,
      tone: `adm-tone-st-${k}`,
      value: n(a.cards.this[k]),
      help: k === "closed" ? fill(t.cards.clients, { n: n(a.cards.this.clients) }) : t.cards.received,
      change: counted(k),
      href: leadsWithStatus(k, week.from, week.to),
    })),
    {
      key: "total",
      icon: "total",
      tone: "adm-tone-total",
      value: n(a.cards.this.total),
      help: t.cards.total_hint,
      change: counted("total"),
      href: leadsBetween(week.from, week.to),
    },
    {
      key: "first",
      icon: "first",
      tone: "adm-tone-first",
      value: f.this.median === null ? t.cards.first_none : fill(t.cards.first_value, { n: formatHours(f.this.median) }),
      help: fill(t.cards.first_hint, { contacted: n(f.this.contacted), total: n(f.this.total) }),
      change: hours
        ? {
            dir: hours.dir,
            text:
              hours.dir === "same"
                ? t.cards.same
                : fill(t.cards[hours.dir === "down" ? "faster" : "slower"], { n: formatHours(hours.n) }),
          }
        : { dir: "same", text: t.cards.no_compare },
      href: leadsBetween(week.from, week.to),
    },
  ];
  const label = (k: string) => (k === "first" ? t.cards.first : t.cards[k as "new"]);

  return (
    <section aria-labelledby="adm-d-cards">
      <h2 id="adm-d-cards" className="adm-sr">
        {t.cards.label}
      </h2>
      <dl className="adm-metrics adm-metrics-6">
        {cards.map((m) => (
          <div key={m.key} className={`adm-metric ${m.tone}`}>
            <dt className="adm-metric-label">{label(m.key)}</dt>
            <dd className="adm-metric-row">
              <span className="adm-metric-tile">
                <DashIcon name={m.icon} />
              </span>
              <span
                className={`adm-metric-value${m.key === "first" && f.this.median === null ? " adm-metric-value-text" : ""}`}
              >
                {m.value}
              </span>
            </dd>
            <dd className="adm-metric-help">{m.help}</dd>
            <Change dir={m.change.dir} text={m.change.text} />
            <dd className="adm-metric-link">
              <Link href={m.href} prefetch={false}>
                {t.cards.view_list}
                <span className="adm-sr">: {fill(t.cards.view_list_of, { name: label(m.key) })}</span>
              </Link>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ── Leads over time (4.4) ──────────────────────────────────────────────────── */

function LeadsOverTime({ a, q }: { a: DashAnswer; q: DashQuery }) {
  const ps = periods(a.days, q.range);
  const total = ps.reduce((s, p) => s + p.leads, 0);
  const shown = labelEvery(ps.length);
  return (
    <ChartPanel
      id="adm-c-leads"
      title={c.leads.title}
      badge={fill(c.badge_leads, { n: n(total) })}
      showTable={c.show_table}
      className="adm-dash-wide"
      table={{
        caption: c.leads.title,
        head: [c.periods[ps[0]?.unit ?? "day"], c.leads.series],
        rows: ps.map((p) => ({ key: p.key, cells: [<PeriodLink key="name" p={p} />, n(p.leads)] })),
      }}
    >
      {total === 0 ? (
        <p className="adm-chart-empty">{c.leads.empty}</p>
      ) : (
        <ColumnChart
          columns={ps.map((p, i) => ({
            key: p.key,
            short: periodShort(p),
            showShort: shown(i),
            value: p.leads,
            href: leadsBetween(p.from, p.to),
            label: `${periodName(p)}: ${unit("lead", p.leads)}`,
          }))}
          summary={summary(
            c.leads.title,
            ps.map((p) => ({ name: periodName(p), value: p.leads })),
          )}
        />
      )}
    </ChartPanel>
  );
}

/* ── Status overview ────────────────────────────────────────────────────────── */

function StatusOverview({ a, from }: { a: DashAnswer; from: string }) {
  const count = (s: string) => a.by_status.find((k) => k.key === s)?.count ?? 0;
  const total = STATUSES.reduce((s, k) => s + count(k), 0);
  return (
    <Card id="adm-d-status" title={t.status.title} badge={fill(c.badge_leads, { n: n(total) })}>
      <ul className="adm-srows">
        {STATUSES.map((s) => {
          const name = adminText.statuses[s];
          const pct = percent(count(s), total);
          return (
            <li key={s}>
              <Link
                href={leadsWithStatus(s, from, a.today)}
                prefetch={false}
                className={`adm-srow adm-tone-st-${s}`}
                aria-label={fill(t.status.row, { name, count: n(count(s)), pct })}
              >
                <span className="adm-dot" aria-hidden="true" />
                <span className="adm-srow-name">{name}</span> <span className="adm-srow-count">{n(count(s))}</span>{" "}
                <span className="adm-srow-pct">{pct}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* ── Needs attention (4.2, 4.3) ─────────────────────────────────────────────── */

type Item = AttentionList["items"][number];

function AttentionRow(props: {
  title: string;
  hint?: string;
  list: AttentionList;
  all: string;
  meta: (i: Item) => string;
}) {
  const { title, hint, list, all, meta } = props;
  const head = (
    <>
      <span className="adm-attn-name">{title}</span>{" "}
      <span className={`adm-attn-count${list.count > 0 ? " adm-attn-count-on" : ""}`}>{n(list.count)}</span>
    </>
  );
  // Closed when there is nothing in it: no disclosure to open.
  if (list.count === 0) return <li className="adm-attn-row adm-attn-zero">{head}</li>;
  return (
    <li>
      <details className="adm-attn-row">
        <summary>{head}</summary>
        {hint && <p className="adm-note">{hint}</p>}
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
        <Link href={all} prefetch={false} className="adm-attn-all">
          {fill(t.attention.see_all, { n: n(list.count) })}
        </Link>
      </details>
    </li>
  );
}

function Attention({ a }: { a: DashAnswer }) {
  const received = (i: Item) => fill(t.attention.received, { when: formatWhen(i.at!) });
  const at = a.attention;
  const total = at.new_late.count + at.overdue.count + at.unassigned.count;
  return (
    <Card id="adm-d-attn" title={t.attention.title} badge={total === 0 ? t.attention.badge_none : n(total)}>
      <ul className="adm-attn">
        <AttentionRow
          title={t.attention.new_late}
          hint={t.attention.new_late_hint}
          list={at.new_late}
          all={leadsHref(DEFAULT_QUERY, { status: "new", sort: "received", dir: "asc" })}
          meta={received}
        />
        <AttentionRow
          title={t.attention.overdue}
          list={at.overdue}
          all={leadsHref(DEFAULT_QUERY, { view: "overdue" })}
          meta={(i) => `${fill(t.attention.due, { day: formatDay(i.on!) })} · ${i.person ?? t.attention.nobody}`}
        />
        <AttentionRow
          title={t.attention.unassigned}
          list={at.unassigned}
          all={leadsHref(DEFAULT_QUERY, { view: "unassigned" })}
          meta={received}
        />
      </ul>
    </Card>
  );
}

/* ── By form, by service, how they heard (4.5) ──────────────────────────────── */

/** A keyed count's name: the option's own text, or "Not given". */
const keyName = (k: Keyed) => k.key ?? c.not_given;

function Categories({ a, q }: { a: DashAnswer; q: DashQuery }) {
  const only = (change: Partial<DashQuery>) => dashHref(q, { form: null, service: null, heard: null, ...change });
  const formCount = (f: string) => a.by_form.find((k) => k.key === f)?.count ?? 0;
  const formTotal = FORMS.reduce((s, f) => s + formCount(f), 0);
  const slices = FORMS.map((f, i) => ({
    key: f,
    name: adminText.forms[f],
    value: formCount(f),
    pct: percent(formCount(f), formTotal),
    href: only({ form: f }),
    tone: `adm-tone-cat-${i + 1}`,
  }));

  // In the order of the firm's own options (a color stays with its option), "Not given" last.
  const ordered = (list: Keyed[], options: readonly string[]) =>
    [...list].sort((x, y) => {
      const place = (k: Keyed) => (k.key === null ? 1e6 : options.includes(k.key) ? options.indexOf(k.key) : 1e5);
      return place(x) - place(y);
    });
  const bars = (list: Keyed[], options: readonly string[], prefix: string, href: (k: Keyed) => string): Bar[] =>
    ordered(list, options).map((k) => ({
      key: `${prefix}-${k.key ?? NOT_GIVEN}`,
      name: keyName(k),
      value: k.count,
      href: href(k),
      label: `${keyName(k)}: ${unit("lead", k.count)}`,
      tone: categoryTone(k.key, options),
    }));
  const services = bars(a.by_service, SERVICES, "service", (k) => only({ service: k.key ?? NOT_GIVEN }));
  const heard = bars(a.by_heard, HEARD, "heard", (k) => only({ heard: k.key ?? NOT_GIVEN }));
  const sum = (list: Bar[]) => list.reduce((s, b) => s + b.value, 0);

  const barPanel = (id: string, title: string, column: string, list: Bar[]) => (
    <ChartPanel
      id={id}
      title={title}
      badge={fill(c.badge_leads, { n: n(sum(list)) })}
      showTable={c.show_table}
      table={{
        caption: title,
        head: [column, c.leads.series],
        rows: list.map((b) => ({ key: b.key, cells: [b.name, n(b.value)] })),
      }}
    >
      {list.length === 0 ? (
        <p className="adm-chart-empty">{c.empty}</p>
      ) : (
        <BarChart bars={list} summary={summary(title, list)} />
      )}
    </ChartPanel>
  );

  return (
    <div className="adm-dash-grid adm-dash-three">
      <ChartPanel
        id="adm-c-form"
        title={c.form.title}
        badge={fill(c.badge_leads, { n: n(formTotal) })}
        showTable={c.show_table}
        table={{
          caption: c.form.title,
          head: [c.form.column, c.leads.series],
          rows: slices.map((s) => ({ key: s.key, cells: [s.name, n(s.value)] })),
        }}
      >
        {formTotal === 0 ? (
          <p className="adm-chart-empty">{c.empty}</p>
        ) : (
          <DonutChart
            slices={slices}
            total={formTotal}
            totalLabel={c.donut_total}
            summary={summary(c.form.title, slices)}
          />
        )}
      </ChartPanel>
      {barPanel("adm-c-service", c.service.title, c.service.column, services)}
      {barPanel("adm-c-heard", c.heard.title, c.heard.column, heard)}
    </div>
  );
}

/* ── Visitors (G, H) ────────────────────────────────────────────────────────── */

function Visitors({ a, q }: { a: DashAnswer; q: DashQuery }) {
  const ps = periods(a.days, q.range);
  const periodHead = c.periods[ps[0]?.unit ?? "day"];
  const shown = labelEvery(ps.length);
  const point = (p: Period, i: number, value: number, label: string, linked = true): Point => ({
    key: p.key,
    short: periodShort(p),
    showShort: shown(i),
    value,
    href: linked ? leadsBetween(p.from, p.to) : undefined,
    label: `${periodName(p)}: ${label}`,
  });
  const totals = ps.reduce((s, p) => ({ leads: s.leads + p.leads, visits: s.visits + p.visits }), {
    leads: 0,
    visits: 0,
  });
  const named = (value: (p: Period) => number) => ps.map((p) => ({ name: periodName(p), value: value(p) }));
  const timeRows = (cells: (p: Period) => string[]) =>
    ps.map((p) => ({ key: p.key, cells: [<PeriodLink key="name" p={p} />, ...cells(p)] }));
  const per100 =
    totals.visits > 0
      ? ((totals.leads / totals.visits) * 100).toLocaleString("en-US", { maximumFractionDigits: 1 })
      : c.conversion.no_rate;

  return (
    <div className="adm-dash-grid adm-dash-main">
      <ChartPanel
        id="adm-c-visitors"
        title={c.visitors.title}
        badge={unit("visit", totals.visits)}
        className="adm-dash-wide"
        showTable={c.show_table}
        table={{
          caption: c.visitors.title,
          head: [periodHead, c.visitors.visits, c.visitors.people],
          rows: timeRows((p) => [n(p.visits), n(p.people)]),
        }}
      >
        <AreaChart
          legend
          series={[
            {
              key: "visits",
              name: c.visitors.visits,
              points: ps.map((p, i) =>
                point(
                  p,
                  i,
                  p.visits,
                  `${unit("visit", p.visits)}, ${unit("person", p.people)}, ${unit("lead", p.leads)}`,
                ),
              ),
            },
            {
              key: "people",
              name: c.visitors.people,
              points: ps.map((p, i) => point(p, i, p.people, unit("person", p.people), false)),
            },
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
        showTable={c.show_table}
        table={{
          caption: c.conversion.title,
          head: [periodHead, c.conversion.visits, c.conversion.leads],
          rows: timeRows((p) => [n(p.visits), n(p.leads)]),
        }}
      >
        <p className="adm-rate">
          <span className="adm-rate-value">{per100}</span>{" "}
          <span className="adm-rate-label">
            {totals.visits > 0 ? c.conversion.per100_label : c.conversion.per100_none}
          </span>
        </p>
        {/* Two measures of different scale: two aligned charts, each with its own axis. */}
        <p className="adm-chart-series">{c.conversion.visits}</p>
        <AreaChart
          small
          series={[
            {
              key: "visits",
              name: c.conversion.visits,
              points: ps.map((p, i) => point(p, i, p.visits, unit("visit", p.visits))),
            },
          ]}
          summary={summary(
            `${c.conversion.title}: ${c.conversion.visits}`,
            named((p) => p.visits),
          )}
        />
        <p className="adm-chart-series">{c.conversion.leads}</p>
        <AreaChart
          small
          series={[
            {
              key: "leads",
              name: c.conversion.leads,
              points: ps.map((p, i) => point(p, i, p.leads, unit("lead", p.leads))),
            },
          ]}
          summary={summary(
            `${c.conversion.title}: ${c.conversion.leads}`,
            named((p) => p.leads),
          )}
        />
      </ChartPanel>
    </div>
  );
}

/* ── Time to first contact, your numbers, per person (L5, 4.8, 4.6) ─────────── */

function FirstContact({ a }: { a: DashAnswer }) {
  const f = firstContact(a.first_contact);
  return (
    <Card id="adm-d-first" title={t.first_contact.title}>
      <dl className="adm-figures">
        {(["this", "last"] as const).map((w) => {
          const m = f[w].median;
          return (
            <div key={w}>
              <dt>{t.first_contact[w]}</dt>
              <dd className={m === null ? "adm-figure adm-figure-text" : "adm-figure"}>
                {m === null ? t.first_contact.none : fill(t.first_contact.hours, { n: formatHours(m) })}
              </dd>
              <dd className="adm-note">
                {fill(t.first_contact.count, { contacted: n(f[w].contacted), total: n(f[w].total) })}
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="adm-note adm-card-foot">{t.first_contact.hint}</p>
    </Card>
  );
}

function Mine({ a }: { a: DashAnswer }) {
  return (
    <Card id="adm-d-mine" title={t.mine.title}>
      <dl className="adm-figures">
        {(["open", "overdue", "due_today"] as const).map((k) => (
          <div key={k}>
            <dt>{t.mine[k]}</dt>
            <dd className="adm-figure">{n(a.mine[k])}</dd>
          </div>
        ))}
        <div>
          <dt>{t.mine.contacts}</dt>
          <dd className="adm-figure">{n(a.mine.contacts_this)}</dd>
          <dd className="adm-note">{fill(t.mine.contacts_hint, { n: n(a.mine.contacts_last) })}</dd>
        </div>
      </dl>
    </Card>
  );
}

function People({ people }: { people: NonNullable<DashAnswer["people"]> }) {
  const p = t.people;
  return (
    <Card id="adm-d-people" title={p.title} badge={p.badge}>
      <p className="adm-note">{p.intro}</p>
      <div className="adm-table-wrap adm-card-table" tabIndex={0} role="group" aria-label={p.title}>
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
    </Card>
  );
}

/* ── Recent leads (4.7) ─────────────────────────────────────────────────────── */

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
    <div id="recent" className="adm-dash-section">
      <Card
        id="adm-d-recent"
        title={r.title}
        action={
          <Link
            href={isFiltered(q) ? (all ?? "/admin/leads") : "/admin/leads"}
            prefetch={false}
            className="adm-card-action"
          >
            {isFiltered(q) && all ? r.see_all : r.view_all}
          </Link>
        }
      >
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
                <RemoveMark />
              </Link>
            ))}
          </div>
        )}
        {isFiltered(q) && <p className="adm-count">{caption}</p>}
        {a.recent.length === 0 ? (
          <p className="adm-chart-empty" role="status">
            {r.none}
          </p>
        ) : (
          <div className="adm-table-wrap adm-card-table" tabIndex={0} role="group" aria-label={caption}>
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
      </Card>
    </div>
  );
}
