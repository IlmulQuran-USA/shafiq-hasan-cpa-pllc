import { ChartPanel } from "@/components/admin/charts/chart-panel";
import { CountryList, WorldMap, type MapCountry } from "@/components/admin/charts/world-map";
import { UNKNOWN_COUNTRY, countryRows, seqStep, type CountryCount } from "@/lib/admin/dashboard";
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
 * the blue scale by visitors, beside it the top eight countries, "Other" and "Unknown",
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
    known.map((x) => [x.country, { step: seqStep(x.people, max), label: tip(x.country, x.people, x.leads) }]),
  );
  return (
    <ChartPanel
      id={id}
      title={k.title}
      badge={counting ? unit("person", visitors) : undefined}
      note={counting ? <p className="adm-note">{k.note}</p> : undefined}
      showTable={c.show_table}
      className={className}
      table={{
        caption: k.title,
        head: [k.country, k.visitors, k.leads],
        rows: rows.map((r) => ({ key: r.country, cells: [countryName(r.country), n(r.people), n(r.leads)] })),
      }}
    >
      {!counting ? (
        <p className="adm-v3-sentence">{c.off_sentence}</p>
      ) : visitors === 0 ? (
        <p className="adm-v3-sentence">{c.first_day}</p>
      ) : (
        <div className="adm-geo">
          <WorldMap width={MAP_WIDTH} height={MAP_HEIGHT} shapes={MAP_SHAPES} countries={shades} summary={k.map} />
          <CountryList
            head={{ name: k.country, visitors: k.visitors, leads: k.leads }}
            rows={rows.map((r) => ({ key: r.country, name: countryName(r.country), people: r.people, leads: r.leads }))}
          />
        </div>
      )}
    </ChartPanel>
  );
}
