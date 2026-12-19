import type { Metadata } from "next";
import Link from "next/link";
import { AreaChart } from "@/components/admin/charts/area-chart";
import { Card } from "@/components/admin/charts/chart-panel";
import { DashIcon, type DashIconName } from "@/components/admin/charts/dash-icons";
import { AdminUnavailable, rpcCode } from "@/lib/admin/access";
import { addDays, formatDay, formatDayShort } from "@/lib/admin/dates";
import { fill } from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import { adminText } from "@/lib/admin/text";
import { CountryPanel } from "@/components/admin/country-panel";
import { countingSince, sinceCounting, type CountryCount } from "@/lib/admin/dashboard";
import { pageName } from "@/lib/admin/page-names";
import { counterOn } from "@/lib/visits/hosts";

export const metadata: Metadata = { title: adminText.visitors.title };

const t = adminText.visitors;
const c = adminText.dashboard.charts;
const sourceText = t.sources.names as Record<string, string>;

/** The periods offered, in days; 30 is the default (docs/admin-v2-plan.md H, I). */
const RANGES = [7, 30, 90, 365] as const;
type Range = (typeof RANGES)[number];
const rangeOf = (v: unknown): Range => RANGES.find((r) => String(r) === v) ?? 30;
const href = (r: Range) => (r === 30 ? "/admin/visitors" : `/admin/visitors?range=${r}`);

type Day = { day: string; views: number; entries: number; people: number };
type Answer = {
  days: Day[];
  pages: { path: string; views: number; entries: number }[];
  sources: { source: string; views: number; entries: number }[];
  leads: number;
  countries: CountryCount[];
};

const n = (v: number) => v.toLocaleString("en-US");
const PLURAL = new Intl.PluralRules("en-US");
const unit = (kind: "lead" | "visit", v: number) =>
  fill(c.units[`${kind}_${PLURAL.select(v) === "one" ? "one" : "other"}`], { n: n(v) });
const MONTH = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" });

/** Per day for up to 90 days; per month (newest first) for a year. */
function rows(days: Day[], range: Range) {
  const list =
    range <= 90
      ? days.map((d) => ({ key: d.day, label: formatDay(d.day), ...d }))
      : [
          ...days
            .reduce((m, d) => {
              const k = d.day.slice(0, 7);
              const a = m.get(k) ?? {
                key: k,
                label: MONTH.format(new Date(`${k}-15T12:00:00Z`)),
                day: k,
                views: 0,
                entries: 0,
                people: 0,
              };
              m.set(k, { ...a, views: a.views + d.views, entries: a.entries + d.entries, people: a.people + d.people });
              return m;
            }, new Map<string, Day & { key: string; label: string }>())
            .values(),
        ];
  return list.reverse();
}

/**
 * /admin/visitors, every member (F): the site's own visit counts (C11, G). admin_visits
 * checks the sign-in rule again and logs the view (view_visitors) before it answers.
 * Counts only: the database holds no address and nothing that identifies a person.
 * While the firm's setting is "off" the page says so.
 */
export default async function VisitorsPage({ searchParams }: PageProps<"/admin/visitors">) {
  const { supabase } = await requireStaffPage();
  const range = rangeOf((await searchParams).range);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  const from = addDays(today, -(range - 1));
  const { data, error } = await supabase.rpc("admin_visits", { p_from: from, p_to: today });
  if (error) throw new AdminUnavailable(rpcCode(error));
  const a = data as unknown as Answer;
  const total = a.days.reduce(
    (s, d) => ({ views: s.views + d.views, entries: s.entries + d.entries, people: s.people + d.people }),
    { views: 0, entries: 0, people: 0 },
  );
  // Leads per 100 visits over the days the counter was on only (as on the Dashboard): a
  // range that began before the counter would compare all its leads with a few days'
  // visits. The answer holds the range's leads as one number, so when counting began
  // inside the range the page asks again from that day (one more view_visitors row,
  // with those dates); with the whole range counted, nothing changes.
  const asDays = a.days.map((d) => ({ day: d.day, leads: 0, visits: d.entries, people: d.people }));
  const since = countingSince(asDays);
  const counted = sinceCounting(asDays, since);
  let leads = a.leads;
  if (since !== null && counted.partial) {
    const again = await supabase.rpc("admin_visits", { p_from: since, p_to: today });
    if (again.error) throw new AdminUnavailable(rpcCode(again.error));
    leads = (again.data as unknown as Answer).leads;
  }
  const visits = since === null ? total.entries : counted.visits;
  const per100 = visits > 0 ? ((leads / visits) * 100).toLocaleString("en-US", { maximumFractionDigits: 1 }) : "–";
  const monthly = range > 90;
  // The chart reads oldest first; the table below stays newest first.
  const chartRows = rows(a.days, range).reverse();
  const noWeekday = (s: string) => s.replace(/^\w+, /, "");
  const point = (d: (typeof chartRows)[number], value: number, unit: string) => ({
    key: d.key,
    short: monthly ? d.label.split(" ")[0].slice(0, 3) : noWeekday(formatDayShort(d.day)),
    value,
    label: `${d.label}: ${n(value)} ${unit}`,
  });

  return (
    <div className="adm-dash">
      <div className="adm-page-head">
        <div>
          <h1 className="adm-title">{t.title}</h1>
          <p className="adm-intro">{t.intro}</p>
        </div>
      </div>

      {!counterOn() && (
        <p className="adm-nudge" role="status">
          {t.off}
        </p>
      )}

      {/* The date note on the left, the range switch on the right: the Dashboard's switch,
          its right edge above the number cards' (visitors-range, item 1). */}
      <div className="adm-visits-range">
        <p className="adm-count">{fill(t.range_note, { from: formatDay(from), to: formatDay(today) })}</p>
        <nav aria-label={t.ranges_label} className="adm-filter adm-segmented adm-segmented-small">
          <ul>
            {RANGES.map((r) => (
              <li key={r}>
                <Link href={href(r)} prefetch={false} aria-current={r === range ? "page" : undefined}>
                  {t.ranges[String(r) as keyof typeof t.ranges]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <dl className="adm-metrics adm-metrics-4">
        {(
          [
            ["visits", t.stats.visits, n(total.entries), t.stats.visits_hint, "adm-tone-cat-1"],
            ["people", t.stats.people, n(total.people), t.stats.people_hint, "adm-tone-cat-3"],
            ["views", t.stats.views, n(total.views), t.stats.views_hint, "adm-tone-cat-5"],
            [
              "rate",
              t.stats.leads,
              per100,
              visits === 0
                ? t.stats.leads_none
                : since !== null && counted.partial
                  ? fill(t.stats.leads_since, { leads: unit("lead", leads), visits: unit("visit", visits), day: formatDay(since) })
                  : fill(t.stats.leads_hint, { leads: unit("lead", leads), visits: unit("visit", visits) }),
              "adm-tone-cat-2",
            ],
          ] as [DashIconName, string, string, string, string][]
        ).map(([icon, label, value, hint, tone]) => (
          <div key={icon} className={`adm-metric adm-stat ${tone}`}>
            <dt className="adm-metric-label">{label}</dt>
            <dd className="adm-metric-tile" aria-hidden="true">
              <DashIcon name={icon} />
            </dd>
            <dd className="adm-metric-value adm-stat-value">{value}</dd>
            <dd className="adm-metric-help adm-stat-hint">{hint}</dd>
          </div>
        ))}
      </dl>

      {total.views === 0 ? (
        <div className="adm-panel adm-empty" role="status">
          <p>{t.empty}</p>
        </div>
      ) : (
        <div className="adm-v3 adm-visits">
          {/* Two rows of twelve columns, each row's cards one height (admin polish 7): the
              visits per day beside where they come from; the countries beside the pages. */}
          <div className="adm-v3-row">
            <Card
              id="adm-v-days"
              title={monthly ? t.days.title_months : t.days.title}
              badge={t.ranges[String(range) as keyof typeof t.ranges]}
              className="adm-chart adm-visits-days adm-span-7"
            >
              <div className="adm-chart-body adm-visits-chart">
                <AreaChart
                  legend
                  series={[
                    {
                      key: "visits",
                      name: t.days.visits,
                      points: chartRows.map((d) => point(d, d.entries, t.days.visits)),
                    },
                    {
                      key: "people",
                      name: t.days.people,
                      points: chartRows.map((d) => point(d, d.people, t.days.people)),
                    },
                  ]}
                  summary={fill(t.days.chart, {
                    title: monthly ? t.days.title_months : t.days.title,
                    total: n(total.entries),
                  })}
                />
              </div>
              {/* The counts per day (or month) under "Show as a table", as under every chart, so the
                  card is as tall as its chart and its row (admin polish 7). */}
              <details className="adm-chart-table">
                <summary>{c.show_table}</summary>
                <div
                  className="adm-table-wrap adm-card-table"
                  tabIndex={0}
                  role="group"
                  aria-label={monthly ? t.days.title_months : t.days.title}
                >
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th scope="col">{monthly ? t.days.month : t.days.date}</th>
                        <th scope="col" className="adm-num">
                          {t.days.visits}
                        </th>
                        <th scope="col" className="adm-num">
                          {t.days.people}
                        </th>
                        <th scope="col" className="adm-num">
                          {t.days.views}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows(a.days, range).map((d) => (
                        <tr key={d.key}>
                          <th scope="row" data-label={monthly ? t.days.month : t.days.date} className="adm-nowrap">
                            {monthly ? d.label : <time dateTime={d.day}>{d.label}</time>}
                          </th>
                          <td data-label={t.days.visits} className="adm-num">
                            {n(d.entries)}
                          </td>
                          <td data-label={t.days.people} className="adm-num">
                            {n(d.people)}
                          </td>
                          <td data-label={t.days.views} className="adm-num">
                            {n(d.views)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </Card>
            <Card id="adm-v-sources" title={t.sources.title} badge={n(a.sources.length)} className="adm-span-5">
              <div className="adm-table-wrap adm-card-table" tabIndex={0} role="group" aria-label={t.sources.title}>
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th scope="col">{t.sources.source}</th>
                      <th scope="col" className="adm-num">
                        {t.sources.visits}
                      </th>
                      <th scope="col" className="adm-num">
                        {t.sources.views}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {a.sources.map((s) => (
                      <tr key={s.source}>
                        <th scope="row" data-label={t.sources.source}>
                          {sourceText[s.source] ?? s.source}
                        </th>
                        <td data-label={t.sources.visits} className="adm-num">
                          {n(s.entries)}
                        </td>
                        <td data-label={t.sources.views} className="adm-num">
                          {n(s.views)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
          <div className="adm-v3-row">
            <CountryPanel id="adm-v-countries" countries={a.countries ?? []} counting className="adm-visits-countries adm-span-7" />
            <Card id="adm-v-pages" title={t.pages.title} badge={n(a.pages.length)} className="adm-span-5">
              <div className="adm-table-wrap adm-card-table" tabIndex={0} role="group" aria-label={t.pages.title}>
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th scope="col">{t.pages.page}</th>
                      <th scope="col" className="adm-num">
                        {t.pages.views}
                      </th>
                      <th scope="col" className="adm-num">
                        {t.pages.entries}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {a.pages.map((p) => (
                      <tr key={p.path}>
                        <th scope="row" data-label={t.pages.page}>
                          {pageName(p.path)}
                          {pageName(p.path) !== p.path && p.path !== "other" && <span className="adm-note">{p.path}</span>}
                        </th>
                        <td data-label={t.pages.views} className="adm-num">
                          {n(p.views)}
                        </td>
                        <td data-label={t.pages.entries} className="adm-num">
                          {n(p.entries)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
