import { describe, expect, it } from "vitest";
import {
  mapStep,
  optionRows,
  categoryTone,
  countryRows,
  funnel,
  goals,
  groupTone,
  heatStep,
  seqStep,
  sourceGroup,
  visitsByGroup,
  type DashAnswer,
} from "@/lib/admin/dashboard";
import { parseHours } from "@/lib/admin/business-time";

/* Admin v3 B (docs/admin-v3-plan.md): the Dashboard's new numbers, computed in the app. */

const cal = { schedule: parseHours("Mo-Fr 09:00-17:00"), holidays: new Set<string>() };

const counts = (o: Partial<Record<string, number>>) => ({
  new: 0,
  contacted: 0,
  booked: 0,
  closed: 0,
  clients: 0,
  spam: 0,
  total: 0,
  ...o,
});

describe("categoryTone: eight colors, a ninth thing is grey", () => {
  const options = ["A", "B", "C", "D", "E", "F", "G", "H", "I"];
  it("gives the first eight options their places and the ninth the neutral", () => {
    expect(options.map((o) => categoryTone(o, options))).toEqual([
      "adm-tone-cat-1",
      "adm-tone-cat-2",
      "adm-tone-cat-3",
      "adm-tone-cat-4",
      "adm-tone-cat-5",
      "adm-tone-cat-6",
      "adm-tone-cat-7",
      "adm-tone-cat-8",
      "adm-tone-cat-none",
    ]);
  });
});

describe("visit sources in five groups", () => {
  it("groups the counter's sources; an email and the unknown are Other", () => {
    expect(["google", "bing", "facebook", "x", "direct", "other-site", "email", "other", "new-thing"].map(sourceGroup)).toEqual(
      ["search", "search", "social", "social", "direct", "sites", "other", "other", "other"],
    );
    expect(groupTone("search")).toBe("adm-tone-cat-1");
    expect(groupTone("sites")).toBe("adm-tone-cat-4");
    expect(groupTone("other")).toBe("adm-tone-cat-none");
  });
  it("adds a day's sources into its groups, a day without visits as zeros", () => {
    const days = [
      { day: "2026-12-01", leads: 0, visits: 3, people: 2 },
      { day: "2026-12-02", leads: 0, visits: 0, people: 0 },
    ];
    const rows = visitsByGroup(days, [
      { day: "2026-12-01", source: "google", visits: 1 },
      { day: "2026-12-01", source: "bing", visits: 1 },
      { day: "2026-12-01", source: "direct", visits: 1 },
      { day: "2026-11-30", source: "google", visits: 9 },
    ]);
    expect(rows).toEqual([
      { day: "2026-12-01", search: 2, social: 0, direct: 1, sites: 0, other: 0 },
      { day: "2026-12-02", search: 0, social: 0, direct: 0, sites: 0, other: 0 },
    ]);
  });
});

describe("goals and the funnel", () => {
  const a = {
    days: [{ day: "2026-12-01", leads: 10, visits: 300, people: 200 }],
    range_cards: { this: counts({ new: 4, contacted: 2, booked: 2, closed: 2, clients: 1, total: 10 }), before: counts({}) },
    contacts: [
      // Monday 10:00 Central to Monday 12:00: 2 office hours, in time.
      { period: "this", received: "2026-12-07T16:00:00Z", contacted: "2026-12-07T18:00:00Z" },
      // Monday 10:00 to Wednesday 10:00: 16 office hours, late.
      { period: "this", received: "2026-12-07T16:00:00Z", contacted: "2026-12-09T16:00:00Z" },
      { period: "this", received: "2026-12-07T16:00:00Z", contacted: null },
      { period: "before", received: "2026-11-02T16:00:00Z", contacted: "2026-11-02T17:00:00Z" },
    ],
  } as unknown as DashAnswer;

  it("replied in time, booked and became clients, with their counts", () => {
    expect(goals(a, cal)).toEqual({
      replied: { part: 1, whole: 2, share: 0.5 },
      booked: { part: 3, whole: 10, share: 0.3 },
      clients: { part: 1, whole: 2, share: 0.5 },
    });
  });
  it("nothing to divide by is null, not 0%", () => {
    const empty = { ...a, contacts: [], range_cards: { this: counts({}), before: counts({}) } } as DashAnswer;
    expect(goals(empty, cal).replied.share).toBeNull();
    expect(goals(empty, cal).clients.share).toBeNull();
  });
  it("visitors, leads, contacted, booked, became a client, each against the step before", () => {
    const steps = funnel(a, true);
    expect(steps.map((s) => [s.key, s.value])).toEqual([
      ["visitors", 200],
      ["leads", 10],
      ["contacted", 6],
      ["booked", 3],
      ["clients", 1],
    ]);
    expect(steps[0].ofBefore).toBeNull();
    expect(steps[1].ofBefore).toBe(0.05);
    expect(steps[4].ofBefore).toBeCloseTo(1 / 3);
  });
  it("without the counter there is no visitors step", () => {
    expect(funnel(a, false).map((s) => s.key)).toEqual(["leads", "contacted", "booked", "clients"]);
  });
});

describe("countries: top eight, then Other, then Unknown last", () => {
  const row = (country: string, people: number, leads = 0) => ({ country, views: people, entries: people, people, leads });
  it("orders by visitors and adds up the rest", () => {
    const list = [
      row("ZZ", 50, 1),
      ...["US", "CA", "BD", "GB", "IN", "PK", "AE", "SA", "DE", "FR"].map((c, i) => row(c, 100 - i * 5, i % 2)),
    ];
    const rows = countryRows(list);
    expect(rows.map((r) => r.country)).toEqual(["US", "CA", "BD", "GB", "IN", "PK", "AE", "SA", "other", "ZZ"]);
    expect(rows[8]).toEqual({ country: "other", views: 115, entries: 115, people: 115, leads: 1 });
    expect(rows.at(-1)?.people).toBe(50);
  });
  it("no Other row when eight or fewer, no Unknown row when none", () => {
    expect(countryRows([row("US", 3), row("CA", 1)]).map((r) => r.country)).toEqual(["US", "CA"]);
  });
});

describe("the blue scale", () => {
  it("map: seven steps against the largest, 0 for none", () => {
    expect([0, 1, 14, 15, 50, 100].map((v) => seqStep(v, 100))).toEqual([0, 1, 1, 2, 4, 7]);
    expect(seqStep(5, 0)).toBe(0);
  });
  it("heat grid: never step 4 (neither ink reads on it)", () => {
    const steps = Array.from({ length: 101 }, (_, v) => heatStep(v, 100));
    expect(steps).not.toContain(4);
    expect(new Set(steps)).toEqual(new Set([0, 1, 2, 3, 5, 6, 7]));
    expect(heatStep(100, 100)).toBe(7);
  });

  it("the map: no visits is 0; any visit is step 3 to 7 on a square-root scale", () => {
    expect(mapStep(0, 407)).toBe(0);
    expect(mapStep(5, 0)).toBe(0);
    // 3 of 407 (the reviewer's case) is a clear blue, never the faintest steps.
    expect(mapStep(3, 407)).toBe(3);
    expect(mapStep(1, 10000)).toBe(3);
    expect(mapStep(407, 407)).toBe(7);
    // The square root: a quarter of the busiest is half way up (step 5), not step 4 or lower.
    expect(mapStep(100, 400)).toBe(5);
    const steps = Array.from({ length: 401 }, (_, v) => mapStep(v, 400));
    expect(new Set(steps)).toEqual(new Set([0, 3, 4, 5, 6, 7]));
    for (let v = 1; v < 400; v++) expect(steps[v + 1]).toBeGreaterThanOrEqual(steps[v]);
  });
});

describe("By service and How they heard: every option of the firm's list (admin polish 2, item 5)", () => {
  const options = ["Tax", "Bookkeeping", "Payroll", "IRS", "Formation", "Other"] as const;

  it("lists the options with leads largest first, the catch-all and Not given last, then the rest at 0 in the firm's order", () => {
    const rows = optionRows(
      [
        { key: "Other", count: 9 },
        { key: "Payroll", count: 2 },
        { key: null, count: 4 },
        { key: "Tax", count: 5 },
      ],
      options,
    );
    expect(rows).toEqual([
      { key: "Tax", count: 5 },
      { key: "Payroll", count: 2 },
      { key: "Other", count: 9 },
      { key: null, count: 4 },
      { key: "Bookkeeping", count: 0 },
      { key: "IRS", count: 0 },
      { key: "Formation", count: 0 },
    ]);
  });

  it("shows every option at 0 when there are no leads, and no Not given row", () => {
    expect(optionRows([], options).map((k) => [k.key, k.count])).toEqual(options.map((o) => [o, 0]));
  });

  it("keeps a retired option that still has leads; ties keep the firm's order", () => {
    const rows = optionRows(
      [
        { key: "Retired", count: 3 },
        { key: "IRS", count: 3 },
        { key: "Bookkeeping", count: 3 },
      ],
      options,
    );
    expect(rows.slice(0, 3).map((k) => k.key)).toEqual(["Bookkeeping", "IRS", "Retired"]);
    expect(rows).toHaveLength(3 + 4);
  });
});
