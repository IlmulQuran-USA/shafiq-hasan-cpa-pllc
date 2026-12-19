import { formatDay } from "@/lib/admin/dates";
import { countChange, countedPeriods, type DashAnswer, type Direction } from "@/lib/admin/dashboard";
import { fill } from "@/lib/admin/format";
import { adminText } from "@/lib/admin/text";

/*
 * The Dashboard's "Leads per 100 visitors" card (rate-since-counting): its figure, the line
 * under it and its comparison, from the days the counter was on only. A pure function of
 * the Dashboard's answer, so the unit tests read the card's words without the page.
 */

const t = adminText.dashboard;
const n = (v: number) => v.toLocaleString("en-US");
const PLURAL = new Intl.PluralRules("en-US");

/** "1 lead", "2 leads", "1 visitor"…: the admin's unit words, singular for one. */
export const unitText = (kind: "lead" | "visit" | "person" | "visitor", v: number) =>
  fill(t.charts.units[`${kind}_${PLURAL.select(v) === "one" ? "one" : "other"}`], { n: n(v) });

/** "3 more than the 30 days before", "Same as the days before"… */
export const countText = (ch: { dir: Direction; n: number }, digits = 0) =>
  ch.dir === "same"
    ? t.cards.same_range
    : fill(t.cards[ch.dir === "up" ? "more_range" : "fewer_range"], {
        n: ch.n.toLocaleString("en-US", { maximumFractionDigits: digits }),
      });

export type Per100Tile = {
  value: string;
  /** The value is words, not a figure. */
  text: boolean;
  help: string;
  /** None while the counter is off: the value already says so. */
  change?: { dir: Direction; text: string };
};

export function per100Tile(a: Pick<DashAnswer, "days" | "before" | "range_cards">, counting: boolean): Per100Tile {
  if (!counting) return { value: t.cards.counter_off, text: true, help: t.cards.per100_off };
  const rate = (leads: number, people: number) => (people > 0 ? (leads / people) * 100 : null);
  // Leads are compared with visitors only over the days the counter was on: a period that
  // began before the counter would show far too many leads per visitor.
  const counted = countedPeriods(a);
  const rates = {
    now: rate(counted.now.leads, counted.now.people),
    before: rate(counted.before.leads, counted.before.people),
  };
  // The days before are compared only when the counter was on for every one of them.
  const beforeCounted = counted.before.days === a.before.length;
  const help =
    counted.since === null
      ? fill(t.cards.per100_hint, { leads: unitText("lead", a.range_cards.this.total), people: unitText("visitor", 0) })
      : fill(counted.now.partial ? t.cards.per100_since : t.cards.per100_hint, {
          leads: unitText("lead", counted.now.leads),
          people: unitText("visitor", counted.now.people),
          day: formatDay(counted.since),
        });
  const change =
    rates.now !== null && rates.before !== null && beforeCounted
      ? (() => {
          const ch = countChange(Math.round(rates.now * 10), Math.round(rates.before * 10));
          return { dir: ch.dir, text: countText({ dir: ch.dir, n: ch.n / 10 }, 1) };
        })()
      : { dir: "same" as const, text: t.cards.no_compare_range };
  return {
    value: rates.now === null ? t.cards.per100_none : rates.now.toLocaleString("en-US", { maximumFractionDigits: 1 }),
    text: rates.now === null,
    help,
    change,
  };
}
