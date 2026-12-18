import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BarChart, type Bar } from "@/components/admin/charts/bar-chart";
import { Card, ChartPanel } from "@/components/admin/charts/chart-panel";
import { ColumnChart } from "@/components/admin/charts/column-chart";
import { DashIcon, type DashIconName } from "@/components/admin/charts/dash-icons";
import { DonutChart } from "@/components/admin/charts/donut-chart";
import { Funnel } from "@/components/admin/charts/funnel";
import { CountryPanel } from "@/components/admin/country-panel";
import { LocalClock } from "@/components/admin/local-clock";
import { RemoveMark } from "@/components/admin/charts/remove-mark";
import { Rings } from "@/components/admin/charts/rings";
import { Sparkline } from "@/components/admin/charts/sparkline";
import { StackedArea } from "@/components/admin/charts/stacked-area";
import { StackedBars } from "@/components/admin/charts/stacked-bars";
import site from "../../../../content/site.json";
import { AdminUnavailable, rpcCode } from "@/lib/admin/access";
import { percent } from "@/lib/admin/chart-scale";
import {
  NOT_GIVEN,
  RANGES,
  SOURCE_GROUPS,
  categoryTone,
  countChange,
  dashArgs,
  dashDates,
  dashHref,
  firstContactRange,
  followUpsHref,
  formatHours,
  funnel,
  goals,
  groupTone,
  heatStep,
  hoursChange,
  isFiltered,
  leadsBetween,
  leadsForFilter,
  leadsWithStatus,
  periods,
  readDashQuery,
  visitsByGroup,
  type AttentionList,
  type DashAnswer,
  type DashDay,
  type DashQuery,
  type Direction,
  type Keyed,
  type Period,
} from "@/lib/admin/dashboard";
import { addDays } from "@/lib/admin/business-time";
import { formatDay, formatDayShort } from "@/lib/admin/dates";
import { fill, formatWhen } from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import { DEFAULT_QUERY, leadsHref } from "@/lib/admin/leads-query";
import { homeTarget } from "@/lib/admin/routing";
import { adminText } from "@/lib/admin/text";
import { pageName } from "@/lib/admin/page-names";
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


const SPARK_STATUSES = ["new", "contacted", "booked", "closed"] as const;
const LEAD_STATUSES = ["new", "contacted", "booked", "closed"] as const;
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const BLOCKS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

/**
 * /admin, every member (F): the Dashboard (docs/admin-v3-plan.md; docs/admin-v2-plan.md
 * C11, H, I, L5, L9; its look in DESIGN.md section 14). admin_dashboard checks the sign-in
 * rule again and logs the view (view_dashboard) before it answers; the per-person numbers
 * come only to the owner. Office time is computed here (business-time.ts). Every chart is
 * drawn on the server and reads without JavaScript; each lead mark opens its leads. An old
 * link to the list (/admin?status=new&page=2) still goes to the leads (the proxy answers it
 * first; this is the same rule for a request the proxy let through).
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
  const counting = counterOn();
  const visitors = a.days.reduce((s, x) => s + x.people, 0);

  return (
    <div className="adm-dash">
      {/* The head: the title and the period on the left; on the right the range switch and
          the viewer's own time (a client component; the server renders nothing for it). */}
      <div className="adm-page-head adm-dash-head">
        <div className="adm-dash-head-text">
          <h1 className="adm-title">{t.title}</h1>
          {a.any_leads && (
            <p className="adm-intro">
              {fill(c.range_note, { from: formatDay(d.from), to: formatDay(a.today) })}{" "}
              <span className="adm-v3-head-note">{fill(t.compare_note, { n: n(q.range) })}</span>
            </p>
          )}
        </div>
        <div className="adm-dash-tools">
          {a.any_leads && (
            <nav aria-label={c.ranges_label} className="adm-filter adm-segmented adm-segmented-small">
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
          <div className="adm-clock-slot">
            <LocalClock label={t.clock.label} pattern={t.clock.value} />
          </div>
        </div>
      </div>

      {!a.any_leads ? (
        <div className="adm-dash-card adm-empty" role="status">
          <p>{t.empty}</p>
        </div>
      ) : (
        <div className="adm-v3">
          {/* The order (admin polish 8): the numbers, then the leads (over time and goals; their
              mix; when they arrive and how fast they are answered), then the visits that bring
              them (over time and pages; where from and how far they go), then the lists of
              work (needs attention, follow-ups, your numbers; per person; recent leads).
              Every row's cards share one height (DESIGN.md section 14, Layout). */}
          <Metrics a={a} from={d.from} counting={counting} />
          <div className="adm-v3-row">
            <LeadsOverTime a={a} q={q} className="adm-span-8" />
            <Goals a={a} />
          </div>
          <Categories a={a} q={q} from={d.from} />
          <div className="adm-v3-row">
            <WhenLeadsArrive a={a} />
            <FirstContact a={a} />
          </div>
          <div className="adm-v3-row">
            <VisitsOverTime a={a} q={q} counting={counting} visitors={visitors} />
            <TopPages a={a} q={q} counting={counting} />
          </div>
          <div className="adm-v3-row">
            <CountryPanel id="adm-c-countries" countries={a.countries} counting={counting} className="adm-span-8" />
            <VisitToClient a={a} from={d.from} counting={counting} />
          </div>
          <div className="adm-v3-row">
            <Attention a={a} />
            <FollowUps a={a} />
            <Mine a={a} />
          </div>
          {role === "owner" && a.people && <People people={a.people} status={a.people_status} />}
          <Recent a={a} q={q} from={d.from} />
        </div>
      )}
    </div>
  );
}

/* ── Number tiles (4.1, L5; v3: over the range, against the days before) ────── */

function Change({ dir, text }: { dir: Direction; text: string }) {
  return (
    <dd className="adm-metric-change">
      <DashIcon name={dir} size={18} />
      {text}
    </dd>
  );
}

const countText = (ch: { dir: Direction; n: number }, digits = 0) =>
  ch.dir === "same"
    ? t.cards.same_range
    : fill(t.cards[ch.dir === "up" ? "more_range" : "fewer_range"], {
        n: ch.n.toLocaleString("en-US", { maximumFractionDigits: digits }),
      });

function Metrics({ a, from, counting }: { a: DashAnswer; from: string; counting: boolean }) {
  const f = firstContactRange(a.contacts);
  const now = a.range_cards.this;
  const before = a.range_cards.before;
  const statusOn = (day: string, k: (typeof SPARK_STATUSES)[number]) =>
    a.status_days.find((r) => r.day === day)?.[k] ?? 0;
  const sum = (list: DashDay[], k: "leads" | "people") => list.reduce((s, x) => s + x[k], 0);
  const people = { now: sum(a.days, "people"), before: sum(a.before, "people") };
  const rate = (leads: number, ppl: number) => (ppl > 0 ? (leads / ppl) * 100 : null);
  const rates = { now: rate(now.total, people.now), before: rate(before.total, people.before) };
  const hours = hoursChange(f.this.median, f.last.median);

  type Tile = {
    key: string;
    label: string;
    icon: DashIconName;
    tone: string;
    value: string;
    text?: boolean;
    help: string;
    /** None on the two visitor tiles while the counter is off: the value already says so. */
    change?: { dir: Direction; text: string };
    spark?: number[];
    href?: string;
  };
  const tiles: Tile[] = [
    ...SPARK_STATUSES.map((k) => ({
      key: k,
      label: t.cards[k],
      icon: k,
      tone: `adm-tone-st-${k}`,
      value: n(now[k]),
      help: k === "closed" ? fill(t.cards.clients, { n: n(now.clients) }) : t.cards.received_range,
      change: { dir: countChange(now[k], before[k]).dir, text: countText(countChange(now[k], before[k])) },
      spark: a.days.map((x) => statusOn(x.day, k)),
      href: leadsWithStatus(k, from, a.today),
    })),
    {
      key: "total",
      label: t.cards.total,
      icon: "total",
      tone: "adm-tone-total",
      value: n(now.total),
      help: t.cards.total_hint,
      change: { dir: countChange(now.total, before.total).dir, text: countText(countChange(now.total, before.total)) },
      spark: a.days.map((x) => x.leads),
      href: leadsBetween(from, a.today),
    },
    {
      key: "first",
      label: t.cards.first,
      icon: "first",
      tone: "adm-tone-first",
      value: f.this.median === null ? t.cards.first_none : fill(t.cards.first_value, { n: formatHours(f.this.median) }),
      text: f.this.median === null,
      help: fill(t.cards.first_hint, { contacted: n(f.this.contacted), total: n(f.this.total) }),
      change: hours
        ? {
            dir: hours.dir,
            text:
              hours.dir === "same"
                ? t.cards.same_range
                : fill(t.cards[hours.dir === "down" ? "faster_range" : "slower_range"], { n: formatHours(hours.n) }),
          }
        : { dir: "same", text: t.cards.no_compare_range },
      href: leadsBetween(from, a.today),
    },
    {
      key: "visitors",
      label: t.cards.visitors,
      icon: "people",
      tone: "adm-tone-visitors",
      value: counting ? n(people.now) : t.cards.counter_off,
      text: !counting,
      help: t.cards.visitors_hint,
      change: counting
        ? { dir: countChange(people.now, people.before).dir, text: countText(countChange(people.now, people.before)) }
        : undefined,
      spark: counting ? a.days.map((x) => x.people) : undefined,
    },
    {
      key: "per100",
      label: t.cards.per100,
      icon: "rate",
      tone: "adm-tone-per100",
      value: !counting
        ? t.cards.counter_off
        : rates.now === null
          ? t.cards.per100_none
          : rates.now.toLocaleString("en-US", { maximumFractionDigits: 1 }),
      text: !counting || rates.now === null,
      // With the counter off, no visitor number anywhere: the hint says why there is none.
      help: counting ? fill(t.cards.per100_hint, { leads: n(now.total), people: n(people.now) }) : t.cards.per100_off,
      change:
        counting && rates.now !== null && rates.before !== null
          ? (() => {
              const ch = countChange(Math.round(rates.now * 10), Math.round(rates.before * 10));
              return { dir: ch.dir, text: countText({ dir: ch.dir, n: ch.n / 10 }, 1) };
            })()
          : counting
            ? { dir: "same", text: t.cards.no_compare_range }
            : undefined,
      spark: counting ? a.days.map((x) => (x.people > 0 ? (x.leads / x.people) * 100 : 0)) : undefined,
    },
  ];

  return (
    <section aria-labelledby="adm-d-cards">
      <h2 id="adm-d-cards" className="adm-sr">
        {t.cards.label_range}
      </h2>
      <dl className="adm-metrics adm-metrics-8">
        {tiles.map((m) => (
          <div key={m.key} className={`adm-metric ${m.tone}${m.href ? " adm-metric-linked" : ""}`}>
            <dt className="adm-metric-label">{m.label}</dt>
            <dd className="adm-metric-row">
              <span className="adm-metric-tile">
                <DashIcon name={m.icon} />
              </span>
              <span className={`adm-metric-value${m.text ? " adm-metric-value-text" : ""}`}>{m.value}</span>
            </dd>
            {m.spark && (
              <dd className="adm-metric-spark">
                <Sparkline values={m.spark} />
              </dd>
            )}
            <dd className="adm-metric-help">{m.help}</dd>
            {m.change && <Change dir={m.change.dir} text={m.change.text} />}
            {/* The whole card opens the list: the link covers it (DESIGN.md section 14), and
                keeps its name for screen readers ("View list: New in this period"). */}
            {m.href && (
              <dd className="adm-metric-link">
                <Link href={m.href} prefetch={false} className="adm-metric-cover">
                  <span className="adm-sr">
                    {t.cards.view_list}: {fill(t.cards.view_list_range, { name: m.label })}
                  </span>
                </Link>
              </dd>
            )}
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ── Leads over time, with the days before (4.4, v3) ────────────────────────── */

function LeadsOverTime({ a, q, className }: { a: DashAnswer; q: DashQuery; className?: string }) {
  const ps = periods(a.days, q.range);
  // The days before, laid on this period: a day before counts where it falls plus the range.
  const shifted = new Map(a.before.map((x) => [addDays(x.day, q.range), x.leads]));
  const before = (p: Period) => {
    let s = 0;
    for (let day = p.from; day <= p.to; day = addDays(day, 1)) s += shifted.get(day) ?? 0;
    return s;
  };
  const total = ps.reduce((s, p) => s + p.leads, 0);
  const beforeName = fill(c.before_series, { n: n(q.range) });
  return (
    <ChartPanel
      id="adm-c-leads"
      title={c.leads.title}
      badge={fill(c.badge_leads, { n: n(total) })}
      showTable={c.show_table}
      className={`adm-dash-fill${className ? ` ${className}` : ""}`}
      table={
        total === 0
          ? undefined
          : {
              caption: c.leads.title,
              head: [c.periods[ps[0]?.unit ?? "day"], c.leads.series, beforeName],
              rows: ps.map((p) => ({ key: p.key, cells: [<PeriodLink key="name" p={p} />, n(p.leads), n(before(p))] })),
            }
      }
    >
      {total === 0 ? (
        <p className="adm-chart-empty">{c.leads.empty}</p>
      ) : (
        <ColumnChart
          legend={{ current: c.this_series, before: beforeName }}
          columns={ps.map((p) => ({
            key: p.key,
            short: periodShort(p),
            value: p.leads,
            before: before(p),
            href: leadsBetween(p.from, p.to),
            label: `${periodName(p)}: ${unit("lead", p.leads)}; ${beforeName}: ${n(before(p))}`,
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

/* ── Goals (v3) ─────────────────────────────────────────────────────────────── */

function Goals({ a }: { a: DashAnswer }) {
  const g = goals(a);
  const ring = (key: keyof typeof g, tone: string) => ({
    key,
    name: c.goals[key],
    share: g[key].share,
    detail: fill(c.goals.detail, { part: n(g[key].part), whole: n(g[key].whole) }),
    tone,
  });
  return (
    <Card id="adm-d-goals" title={c.goals.title} className="adm-span-4">
      <Rings
        none={c.goals.none}
        rings={[ring("replied", "adm-tone-cat-1"), ring("booked", "adm-tone-st-booked"), ring("clients", "adm-tone-cat-7")]}
      />
      <p className="adm-note adm-card-foot">{c.goals.note}</p>
    </Card>
  );
}

/* ── From visit to client (v3) ──────────────────────────────────────────────── */

function VisitToClient({ a, from, counting }: { a: DashAnswer; from: string; counting: boolean }) {
  const k = c.funnel;
  const steps = funnel(a, counting);
  const href = {
    visitors: undefined,
    leads: leadsBetween(from, a.today),
    contacted: leadsWithStatus("contacted", from, a.today),
    booked: leadsWithStatus("booked", from, a.today),
    clients: leadsWithStatus("closed", from, a.today),
  };
  return (
    <ChartPanel
      id="adm-c-funnel"
      title={k.title}
      showTable={c.show_table}
      className="adm-span-4"
      table={{
        caption: k.title,
        head: [c.status_donut.column, c.leads.series, k.share.replace("{pct} ", "")],
        rows: steps.map((s) => ({
          key: s.key,
          cells: [k[s.key], n(s.value), s.ofBefore === null ? "" : percent(s.value, steps[steps.indexOf(s) - 1].value)],
        })),
      }}
    >
      <Funnel
        summary={k.title}
        steps={steps.map((s, i) => ({
          key: s.key,
          name: k[s.key],
          value: s.value,
          share: i === 0 || s.ofBefore === null ? "" : fill(k.share, { pct: percent(s.value, steps[i - 1].value) }),
          href: href[s.key],
        }))}
      />
      <p className="adm-note adm-card-foot">{counting ? k.note : `${k.note} ${k.off_note}`}</p>
    </ChartPanel>
  );
}

/* ── Visits over time by source, top pages (v3) ─────────────────────────────── */

function VisitsOverTime({
  a,
  q,
  counting,
  visitors,
}: {
  a: DashAnswer;
  q: DashQuery;
  counting: boolean;
  visitors: number;
}) {
  const k = c.sources;
  const byDay = visitsByGroup(a.days, a.sources_days);
  const ps = periods(a.days, q.range);
  const inPeriod = (p: Period, g: (typeof SOURCE_GROUPS)[number]) =>
    byDay.filter((x) => x.day >= p.from && x.day <= p.to).reduce((s, x) => s + x[g], 0);
  const layers = SOURCE_GROUPS.map((g) => ({
    key: g,
    name: k.groups[g],
    tone: groupTone(g),
    values: ps.map((p) => inPeriod(p, g)),
  }));
  const total = layers.reduce((s, l) => s + l.values.reduce((x, y) => x + y, 0), 0);
  return (
    <ChartPanel
      id="adm-c-sources"
      title={k.title}
      badge={counting ? unit("visit", total) : undefined}
      showTable={c.show_table}
      className="adm-span-8"
      table={
        !counting || visitors === 0 || total === 0
          ? undefined
          : {
              caption: k.title,
              head: [c.periods[ps[0]?.unit ?? "day"], ...layers.map((l) => l.name)],
              rows: ps.map((p, i) => ({ key: p.key, cells: [periodName(p), ...layers.map((l) => n(l.values[i]))] })),
            }
      }
    >
      {!counting ? (
        <p className="adm-v3-sentence">{c.off_sentence}</p>
      ) : visitors === 0 || total === 0 ? (
        <p className="adm-v3-sentence">{c.first_day}</p>
      ) : (
        <StackedArea
          layers={layers}
          points={ps.map((p, i) => ({
            key: p.key,
            short: periodShort(p),
            label: `${periodName(p)}: ${layers.map((l) => `${l.name} ${n(l.values[i])}`).join(", ")}`,
          }))}
          summary={summary(
            k.title,
            ps.map((p, i) => ({ name: periodName(p), value: layers.reduce((s, l) => s + l.values[i], 0) })),
          )}
        />
      )}
    </ChartPanel>
  );
}

function TopPages({ a, q, counting }: { a: DashAnswer; q: DashQuery; counting: boolean }) {
  const k = c.pages;
  const visitorsHref = q.range === 30 ? "/admin/visitors" : `/admin/visitors?range=${q.range}`;
  const bars: Bar[] = a.pages.map((p) => ({
    key: p.path,
    name: pageName(p.path),
    value: p.views,
    href: visitorsHref,
    label: `${pageName(p.path)}: ${n(p.views)} ${k.views.toLowerCase()}`,
    tone: "adm-tone-cat-1",
  }));
  return (
    <ChartPanel
      id="adm-c-pages"
      title={k.title}
      showTable={c.show_table}
      className="adm-span-4"
      table={
        !counting || bars.length === 0
          ? undefined
          : { caption: k.title, head: [k.column, k.views], rows: bars.map((b) => ({ key: b.key, cells: [b.name, n(b.value)] })) }
      }
    >
      {!counting ? (
        <p className="adm-v3-sentence">{c.off_sentence}</p>
      ) : bars.length === 0 ? (
        <p className="adm-v3-sentence">{c.first_day}</p>
      ) : (
        <BarChart bars={bars} summary={summary(k.title, bars)} />
      )}
    </ChartPanel>
  );
}

/* ── When leads arrive, follow-ups this week (v3) ───────────────────────────── */

function WhenLeadsArrive({ a }: { a: DashAnswer }) {
  const k = c.grid;
  const count = (dow: number, block: number) => a.grid.find((g) => g.dow === dow && g.block === block)?.count ?? 0;
  const max = Math.max(0, ...a.grid.map((g) => g.count));
  return (
    <Card id="adm-d-grid" title={k.title} className="adm-span-8">
      <p className="adm-note">{k.note}</p>
      <div className="adm-heat-wrap">
        <div className="adm-table-wrap" tabIndex={0} role="group" aria-label={k.title}>
          <table className="adm-heat">
            <caption className="adm-sr">{k.title}</caption>
            <thead>
              <tr>
                <th scope="col" className="adm-heat-corner">
                  <span className="adm-sr">{k.weekday}</span>
                </th>
                {BLOCKS.map((b) => (
                  <th key={b} scope="col" className="adm-heat-block">
                    {k.blocks[b]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {WEEKDAYS.map((dow) => (
                <tr key={dow}>
                  <th scope="row" className="adm-heat-day">
                    {/* The short name for the eye, the full one for screen readers (no <abbr>: no underline at rest). */}
                    <span aria-hidden="true">{k.days[dow - 1]}</span>
                    <span className="adm-sr">{k.days_long[dow - 1]}</span>
                  </th>
                  {BLOCKS.map((b) => {
                    const v = count(dow, b);
                    const step = heatStep(v, max);
                    return (
                      <td key={b} className={`adm-heat-cell${step > 0 ? ` adm-heat-on adm-seq-${step}` : ""}`}>
                        {n(v)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}

function FollowUps({ a }: { a: DashAnswer }) {
  const k = c.follow_ups;
  const total = a.follow_ups.reduce((s, x) => s + x.count, 0);
  const href = followUpsHref();
  return (
    <ChartPanel
      id="adm-c-follow"
      title={k.title}
      badge={n(total)}
      showTable={c.show_table}
      className="adm-span-4"
      table={
        total === 0
          ? undefined
          : {
              caption: k.title,
              head: [k.column, k.series],
              rows: a.follow_ups.map((x) => ({
                key: x.on,
                cells: [
                  <Link key="day" href={href} prefetch={false}>
                    {formatDayShort(x.on)}
                  </Link>,
                  n(x.count),
                ],
              })),
            }
      }
    >
      {total === 0 ? (
        <p className="adm-v3-sentence">{k.empty}</p>
      ) : (
        <ColumnChart
          tone="adm-tone-cat-4"
          columns={a.follow_ups.map((x) => ({
            key: x.on,
            short: formatDayShort(x.on).slice(0, 3),
            value: x.count,
            href,
            label: `${formatDayShort(x.on)}: ${n(x.count)}`,
          }))}
          summary={summary(
            k.title,
            a.follow_ups.map((x) => ({ name: formatDayShort(x.on), value: x.count })),
          )}
        />
      )}
      <p className="adm-note adm-card-foot">{k.note}</p>
    </ChartPanel>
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
    <Card
      id="adm-d-attn"
      title={t.attention.title}
      badge={total === 0 ? t.attention.badge_none : n(total)}
      className="adm-span-4"
    >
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

/* ── Leads by status, by service, how they heard, by form (4.5, v3) ─────────── */

/** A keyed count's name: the option's own text, or "Not given". */
const keyName = (k: Keyed) => k.key ?? c.not_given;

function Categories({ a, q, from }: { a: DashAnswer; q: DashQuery; from: string }) {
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
  const statusCount = (s: string) => a.by_status.find((k) => k.key === s)?.count ?? 0;
  const statusTotal = STATUSES.reduce((s, k) => s + statusCount(k), 0);
  const statusSlices = STATUSES.map((s) => ({
    key: s,
    name: adminText.statuses[s],
    value: statusCount(s),
    pct: percent(statusCount(s), statusTotal),
    href: leadsWithStatus(s, from, a.today),
    tone: `adm-tone-st-${s}`,
  }));

  // Largest first; the firm's catch-all option (the last of its list, "Other") and "Not
  // given" always last. A color stays with its option whatever its rank (categoryTone).
  const ordered = (list: Keyed[], options: readonly string[]) => {
    const group = (k: Keyed) => (k.key === null ? 2 : k.key === options.at(-1) ? 1 : 0);
    const place = (k: Keyed) => (k.key !== null && options.includes(k.key) ? options.indexOf(k.key) : options.length);
    return [...list].sort((x, y) => group(x) - group(y) || y.count - x.count || place(x) - place(y));
  };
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
      className="adm-span-3"
      table={
        list.length === 0
          ? undefined
          : { caption: title, head: [column, c.leads.series], rows: list.map((b) => ({ key: b.key, cells: [b.name, n(b.value)] })) }
      }
    >
      {list.length === 0 ? (
        <p className="adm-chart-empty">{c.empty}</p>
      ) : (
        <BarChart bars={list} summary={summary(title, list)} />
      )}
    </ChartPanel>
  );

  const donutPanel = (
    id: string,
    title: string,
    column: string,
    list: typeof slices | typeof statusSlices,
    total: number,
  ) => (
    <ChartPanel
      id={id}
      title={title}
      badge={fill(c.badge_leads, { n: n(total) })}
      showTable={c.show_table}
      className="adm-span-3"
      table={
        total === 0
          ? undefined
          : { caption: title, head: [column, c.leads.series], rows: list.map((s) => ({ key: s.key, cells: [s.name, n(s.value)] })) }
      }
    >
      {total === 0 ? (
        <p className="adm-chart-empty">{c.empty}</p>
      ) : (
        <DonutChart slices={list} total={total} totalLabel={c.donut_total} summary={summary(title, list)} />
      )}
    </ChartPanel>
  );

  return (
    <div className="adm-v3-row">
      {donutPanel("adm-c-status", c.status_donut.title, c.status_donut.column, statusSlices, statusTotal)}
      {barPanel("adm-c-service", c.service.title, c.service.column, services)}
      {barPanel("adm-c-heard", c.heard.title, c.heard.column, heard)}
      {donutPanel("adm-c-form", c.form.title, c.form.column, slices, formTotal)}
    </div>
  );
}

/* ── Time to first contact, your numbers, per person (L5, 4.8, 4.6) ─────────── */

function FirstContact({ a }: { a: DashAnswer }) {
  const f = firstContactRange(a.contacts);
  const name = { this: c.this_series, last: fill(c.before_series, { n: n(a.days.length) }) };
  return (
    <Card id="adm-d-first" title={t.first_contact.title} className="adm-span-4">
      <dl className="adm-figures">
        {(["this", "last"] as const).map((w) => {
          const m = f[w].median;
          return (
            <div key={w}>
              <dt>{name[w]}</dt>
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
    <Card id="adm-d-mine" title={t.mine.title} className="adm-span-4">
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

function People({
  people,
  status,
}: {
  people: NonNullable<DashAnswer["people"]>;
  status: DashAnswer["people_status"];
}) {
  const p = t.people;
  const legend = LEAD_STATUSES.map((s) => ({ key: s, name: adminText.statuses[s], tone: `adm-tone-st-${s}` }));
  const rows = (status ?? []).map((m) => ({
    key: m.id,
    name: m.name,
    segments: LEAD_STATUSES.map((s) => ({
      key: s,
      name: adminText.statuses[s],
      value: m[s],
      tone: `adm-tone-st-${s}`,
      href: leadsHref(DEFAULT_QUERY, { person: m.id, status: s }),
      label: `${m.name}, ${adminText.statuses[s]}: ${unit("lead", m[s])}`,
    })),
  }));
  return (
    <Card id="adm-d-people" title={p.title} badge={p.badge}>
      <p className="adm-note">{p.intro_v3}</p>
      {rows.some((r) => r.segments.some((s) => s.value > 0)) && (
        <StackedBars rows={rows} legend={legend} summary={c.per_person.title} />
      )}
      <div className="adm-table-wrap adm-card-table" tabIndex={0} role="group" aria-label={p.title}>
        <table className="adm-table adm-table-people">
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
                {/* On a phone: the name, then the three numbers on one line, with short labels. */}
                <td data-label={p.short.open} className="adm-num">
                  {n(m.open)}
                </td>
                <td data-label={p.short.overdue} className="adm-num">
                  {n(m.overdue)}
                </td>
                <td data-label={p.short.due_today} className="adm-num">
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
            {/* On a phone, two lines a lead: name and status; then date and form. */}
            <table className="adm-table adm-table-recent">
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
                    <td data-label={r.received} className="adm-nowrap adm-recent-when">
                      <time dateTime={l.at}>{formatWhen(l.at)}</time>
                    </td>
                    <td data-label={r.form} className="adm-recent-form">
                      {adminText.forms[l.form]}
                    </td>
                    <td data-label={r.status} className="adm-recent-status">
                      <span className={`adm-status adm-status-${l.status}`}>{adminText.statuses[l.status]}</span>
                    </td>
                    <td data-label={r.person} className="adm-recent-person">
                      {l.person ?? r.nobody}
                    </td>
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
