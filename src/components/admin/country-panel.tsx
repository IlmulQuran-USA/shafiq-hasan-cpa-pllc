import { ChartPanel } from "@/components/admin/charts/chart-panel";
import { CountryList, WorldMap, type MapCountry } from "@/components/admin/charts/world-map";
import { MAP_STEPS, UNKNOWN_COUNTRY, countryRows, mapStep, type CountryCount } from "@/lib/admin/dashboard";
import { fill } from "@/lib/admin/format";
import { adminText } from "@/lib/admin/text";
import { MAP_HEIGHT, MAP_SHAPES, MAP_WIDTH } from "@/lib/admin/world-map";

const c = adminText.dashboard.charts;
const k = c.countries;
const n = (v: number) => v.toLocaleString("en-US");
const PLURAL = new Intl.PluralRules("en-US");
const unit = (kind: "lead" | "person", v: number) =>
  fill(c.units[`${kind}_${PLURAL.select(v) === "one" ? "one" : "other"}`], { n: n(v) });

/** A country's name in English from its two-letter code; "Other" and "Unknown" from the texts. */
const REGION = new Intl.DisplayNames(["en"], { type: "region" });
export function countryName(code: string) {
  if (code === "other") return k.other;
  if (code === UNKNOWN_COUNTRY) return k.unknown;
  try {
    return REGION.of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * "Visitors and leads by country" (docs/admin-v3-plan.md): the Equal Earth map shaded in
 * the blue scale by visitors (mapStep), with its colour key; under it the top eight
 * countries, "Other" and "Unknown",
 * and the same rows as a table. The map's shapes come from src/lib/admin/world-map.ts
 * (server-only) as props, so they are in the admin page's HTML only. The Dashboard and
 * the Visitors page both show it. With the counter off, or nothing counted yet, one
 * plain sentence instead.
 */
export function CountryPanel({
  id,
  countries,
  counting,
  className,
}: {
  id: string;
  countries: CountryCount[];
  counting: boolean;
  className?: string;
}) {
  const rows = countryRows(countries);
  const visitors = countries.reduce((s, x) => s + x.people, 0);
  const known = countries.filter((x) => x.country !== UNKNOWN_COUNTRY && x.people > 0);
  const max = Math.max(0, ...known.map((x) => x.people));
  const tip = (code: string, people: number, leads: number) =>
    fill(k.tip, { name: countryName(code), visitors: unit("person", people), leads: unit("lead", leads) });
  const shades: Record<string, MapCountry> = Object.fromEntries(
    known.map((x) => [x.country, { step: mapStep(x.people, max), label: tip(x.country, x.people, x.leads) }]),
  );
  return (
    <ChartPanel
      id={id}
      title={k.title}
      badge={counting ? unit("person", visitors) : undefined}
      note={counting ? k.note : undefined}
      showTable={c.show_table}
      className={className}
      table={
        !counting || visitors === 0
          ? undefined
          : {
              caption: k.title,
              head: [k.country, k.visitors, k.leads],
              rows: rows.map((r) => ({ key: r.country, cells: [countryName(r.country), n(r.people), n(r.leads)] })),
            }
      }
    >
      {!counting ? (
        <p className="adm-v3-sentence">{c.off_sentence}</p>
      ) : visitors === 0 ? (
        <p className="adm-v3-sentence">{c.first_day}</p>
      ) : (
        <div className="adm-geo-box">
          <div className="adm-geo">
            <div className="adm-map-wrap">
              <WorldMap width={MAP_WIDTH} height={MAP_HEIGHT} shapes={MAP_SHAPES} countries={shades} summary={k.map} />
              <MapKey />
            </div>
            <CountryList
              head={{ name: k.country, visitors: k.visitors, leads: k.leads }}
              rows={rows.map((r) => ({ key: r.country, name: countryName(r.country), people: r.people, leads: r.leads }))}
            />
          </div>
        </div>
      )}
    </ChartPanel>
  );
}

/**
 * The map's colours: "No visits", then the five blue steps from fewer to more. Hidden from
 * screen readers: the rows and the table give the numbers themselves.
 */
function MapKey() {
  return (
    <div className="adm-map-key" aria-hidden="true">
      <span className="adm-map-key-item">
        <svg width="14" height="14" focusable="false">
          <rect className="adm-map-c adm-seq-0" x="0.5" y="0.5" width="13" height="13" rx="3" />
        </svg>
        {k.key_none}
      </span>
      <span className="adm-map-key-item">
        {k.key_fewer}
        <svg width={MAP_STEPS.length * 16} height="14" focusable="false">
          {MAP_STEPS.map((step, i) => (
            <rect key={step} className={`adm-seq-${step}`} x={i * 16} y="0" width="14" height="14" rx="3" />
          ))}
        </svg>
        {k.key_more}
      </span>
    </div>
  );
}
