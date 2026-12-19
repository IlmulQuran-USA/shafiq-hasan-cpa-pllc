import { describe, expect, it } from "vitest";
import type { DashAnswer } from "@/lib/admin/dashboard";
import { formatDay } from "@/lib/admin/dates";
import { fill } from "@/lib/admin/format";
import { per100Tile } from "@/lib/admin/per100";
import { adminText } from "@/lib/admin/text";

/*
 * rate-since-counting: the Dashboard's "Leads per 100 visitors" card compares leads with
 * visitors only over the days the visit counter was on (turned on 2026-12-17). Before this,
 * 8 leads of 30 days against 2 days' visitors showed 133.3.
 */

const cards = adminText.dashboard.cards;

/** `count` days from `first` (oldest first); `on(i)` says whether the counter counted day i. */
const period = (first: string, count: number, on: (i: number) => boolean, leads = 1, people = 20) =>
  Array.from({ length: count }, (_, i) => {
    const d = new Date(`${first}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return { day: d.toISOString().slice(0, 10), leads, visits: on(i) ? people + 10 : 0, people: on(i) ? people : 0 };
  });
const total = (days: { leads: number }[]) => days.reduce((s, d) => s + d.leads, 0);
const answer = (days: ReturnType<typeof period>, before: ReturnType<typeof period>) =>
  ({
    days,
    before,
    range_cards: { this: { total: total(days) }, before: { total: total(before) } },
  }) as unknown as DashAnswer;

describe("Leads per 100 visitors, over the days the counter was on", () => {
  it("the counter on for the last 2 of 30 days: those 2 days only, the day named, nothing compared", () => {
    const days = period("2026-11-20", 30, (i) => i >= 28);
    const tile = per100Tile(answer(days, period("2026-10-21", 30, () => false)), true);
    // 2 leads from 40 visitors, not 30 leads from 40.
    expect(tile.value).toBe("5");
    expect(tile.text).toBe(false);
    expect(tile.help).toBe(
      fill(cards.per100_since, { leads: "2 leads", people: "40 visitors", day: formatDay(days[28].day) }),
    );
    expect(tile.help).toMatch(/^2 leads from 40 visitors since \w{3} \d{1,2}, 2026, when counting began$/);
    expect(tile.change).toEqual({ dir: "same", text: cards.no_compare_range });
  });

  it("the counter on for the whole period and the days before: every number as today", () => {
    const days = period("2026-11-20", 30, () => true);
    const before = period("2026-10-21", 30, () => true, 2);
    const tile = per100Tile(answer(days, before), true);
    // As before this change: the range's leads (30) against its visitors (600); the days
    // before 60 against 600.
    expect(tile.value).toBe("5");
    expect(tile.help).toBe("30 leads from 600 visitors");
    expect(tile.change).toEqual({ dir: "down", text: fill(cards.fewer_range, { n: "5" }) });
  });

  it("the days before counted only in part: nothing compared", () => {
    const tile = per100Tile(
      answer(period("2026-11-20", 30, () => true), period("2026-10-21", 30, (i) => i >= 10, 2)),
      true,
    );
    expect(tile.help).toBe("30 leads from 600 visitors");
    expect(tile.change).toEqual({ dir: "same", text: cards.no_compare_range });
  });

  it("the counter on, no visit yet: No visitors counted yet, as today", () => {
    const tile = per100Tile(answer(period("2026-11-20", 30, () => false), period("2026-10-21", 30, () => false)), true);
    expect(tile.value).toBe(cards.per100_none);
    expect(tile.text).toBe(true);
    expect(tile.help).toBe("30 leads from 0 visitors");
    expect(tile.change).toEqual({ dir: "same", text: cards.no_compare_range });
  });

  it("1 lead and 1 visitor: singular words", () => {
    const tile = per100Tile(answer(period("2026-12-18", 1, () => true, 1, 1), []), true);
    expect(tile.value).toBe("100");
    expect(tile.help).toBe("1 lead from 1 visitor");
  });

  it("the counter off: the card says so, no comparison", () => {
    expect(per100Tile(answer(period("2026-11-20", 30, () => true), []), false)).toEqual({
      value: cards.counter_off,
      text: true,
      help: cards.per100_off,
    });
  });
});
