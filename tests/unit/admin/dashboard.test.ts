import { describe, expect, it } from "vitest";
import { parseHours, type OfficeCalendar } from "@/lib/admin/business-time";
import {
  DEFAULT_DASH,
  dashArgs,
  dashDates,
  dashHref,
  firstContact,
  formatHours,
  leadsBetween,
  leadsForFilter,
  leadsWithStatus,
  periods,
  readDashQuery,
  type DashDay,
} from "@/lib/admin/dashboard";

/* The Dashboard's address, its database arguments and the shaping of the answer (C11, H, L5). */

const weekdays: OfficeCalendar = { schedule: parseHours("Mo-Fr 09:00-17:00"), holidays: new Set() };

describe("the Dashboard's address", () => {
  it("reads the range and the filters strictly; anything unknown falls back to the default", () => {
    expect(readDashQuery({})).toEqual(DEFAULT_DASH);
    expect(readDashQuery({ range: "90", form: "callback", service: " Payroll ", heard: "Google" })).toEqual({
      range: 90,
      form: "callback",
      service: "Payroll",
      heard: "Google",
    });
    expect(readDashQuery({ range: "7", form: "webinar", service: "x".repeat(201), heard: "  " })).toEqual(DEFAULT_DASH);
    expect(readDashQuery({ range: ["365", "30"], form: ["home"] })).toMatchObject({ range: 365, form: "home" });
  });

  it("builds its own links: the default range left out, a filter jumps to the recent leads", () => {
    expect(dashHref(DEFAULT_DASH)).toBe("/admin");
    expect(dashHref(DEFAULT_DASH, { range: 365 })).toBe("/admin?range=365");
    expect(dashHref(DEFAULT_DASH, { form: "contact" })).toBe("/admin?form=contact#recent");
    expect(dashHref({ ...DEFAULT_DASH, range: 90 }, { service: "Tax & Audit" })).toBe(
      "/admin?range=90&service=Tax+%26+Audit#recent",
    );
    // The chips' remove link keeps the other filters and the range.
    expect(dashHref({ range: 90, form: "home", service: "Payroll", heard: null }, { form: null })).toBe(
      "/admin?range=90&service=Payroll#recent",
    );
  });

  it("is never an old list link: the redirect to the leads looks only at status and page", async () => {
    const { homeTarget } = await import("@/lib/admin/routing");
    const href = dashHref({ range: 90, form: "home", service: "-", heard: "Google" });
    const u = new URL(href, "https://x.test");
    expect(homeTarget(u.pathname, u.searchParams)).toBeNull();
  });
});

describe("the arguments of admin_dashboard", () => {
  it("this week from Monday, the range back from today, the cutoff 8 office hours back (C11)", () => {
    // Wednesday, Dec 16 2026, 10:00 Central.
    const d = dashDates(DEFAULT_DASH, new Date("2026-12-16T16:00:00Z"), weekdays);
    expect(d).toEqual({
      today: "2026-12-16",
      weekStart: "2026-12-14",
      weekEnd: "2026-12-20",
      from: "2026-11-17",
      newBefore: new Date("2026-12-15T16:00:00Z"),
    });
    expect(dashDates({ ...DEFAULT_DASH, range: 365 }, new Date("2026-12-16T16:00:00Z"), weekdays).from).toBe(
      "2025-12-17",
    );
  });

  it("late on Sunday in Chicago is still Sunday, and its week began on Monday", () => {
    const d = dashDates(DEFAULT_DASH, new Date("2026-12-21T05:30:00Z"), weekdays);
    expect(d).toMatchObject({ today: "2026-12-20", weekStart: "2026-12-14", weekEnd: "2026-12-20" });
  });

  it("passes the filters, with the 'not given' bar as an empty value", () => {
    const d = dashDates(DEFAULT_DASH, new Date("2026-12-16T16:00:00Z"), weekdays);
    expect(dashArgs({ range: 30, form: "home", service: "-", heard: "Google" }, d)).toEqual({
      p_week_start: "2026-12-14",
      p_week_end: "2026-12-20",
      p_new_before: "2026-12-15T16:00:00.000Z",
      p_from: "2026-11-17",
      p_form: "home",
      p_service: "",
      p_heard: "Google",
    });
    expect(dashArgs(DEFAULT_DASH, d)).toMatchObject({ p_form: undefined, p_service: undefined, p_heard: undefined });
  });
});

describe("links into the Leads list (H: a click filters the table)", () => {
  it("a point in time, a status, the Dashboard's filter where the list has it", () => {
    expect(leadsBetween("2026-12-03", "2026-12-03")).toBe("/admin/leads?from=2026-12-03&to=2026-12-03");
    expect(leadsWithStatus("booked", "2026-11-17", "2026-12-16")).toBe(
      "/admin/leads?status=booked&from=2026-11-17&to=2026-12-16",
    );
    expect(leadsForFilter({ ...DEFAULT_DASH, form: "contact" }, "2026-11-17", "2026-12-16")).toBe(
      "/admin/leads?form=contact&from=2026-11-17&to=2026-12-16",
    );
    // The list has no "heard" filter and no "not given" service: no link rather than a wrong one.
    expect(leadsForFilter({ ...DEFAULT_DASH, heard: "Google" }, "2026-11-17", "2026-12-16")).toBeNull();
    expect(leadsForFilter({ ...DEFAULT_DASH, service: "-" }, "2026-11-17", "2026-12-16")).toBeNull();
  });
});

describe("periods: days for 30 days, weeks for 90, months for 12 months", () => {
  const days = (from: string, count: number): DashDay[] =>
    Array.from({ length: count }, (_, i) => {
      const day = new Date(Date.parse(`${from}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
      return { day, leads: 1, visits: 10, people: 4 };
    });

  it("30 days stay days", () => {
    const p = periods(days("2026-11-17", 30), 30);
    expect(p).toHaveLength(30);
    expect(p[0]).toMatchObject({ key: "2026-11-17", unit: "day", from: "2026-11-17", to: "2026-11-17", leads: 1 });
  });

  it("90 days become weeks from Monday; the first and last weeks may be short; nothing is lost", () => {
    const p = periods(days("2026-09-18", 90), 90);
    expect(p[0]).toMatchObject({ key: "2026-09-14", unit: "week", from: "2026-09-18", to: "2026-09-20", leads: 3 });
    expect(p[1]).toMatchObject({ key: "2026-09-21", from: "2026-09-21", to: "2026-09-27", leads: 7, visits: 70 });
    expect(p.reduce((s, x) => s + x.leads, 0)).toBe(90);
  });

  it("12 months become months", () => {
    const p = periods(days("2025-12-17", 365), 365);
    expect(p.map((x) => x.key)).toEqual([
      "2025-12",
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(p[1]).toMatchObject({ unit: "month", from: "2026-01-01", to: "2026-01-31", leads: 31 });
    expect(p.reduce((s, x) => s + x.people, 0)).toBe(365 * 4);
  });
});

describe("time to first contact (L5): median office hours, this week and last week", () => {
  it("counts office hours only, and leaves out the leads not contacted yet", () => {
    const f = firstContact(
      [
        // Friday 4 pm, contacted Monday 10 am: 2 office hours.
        { week: "last", received: "2026-12-11T22:00:00Z", contacted: "2026-12-14T16:00:00Z" },
        // Monday 9 am, contacted 9:30: half an hour.
        { week: "this", received: "2026-12-14T15:00:00Z", contacted: "2026-12-14T15:30:00Z" },
        // Monday 10 am, contacted 1 pm: 3 hours.
        { week: "this", received: "2026-12-14T16:00:00Z", contacted: "2026-12-14T19:00:00Z" },
        // Saturday, contacted Monday 9:15: a quarter of an hour.
        { week: "this", received: "2026-12-12T18:00:00Z", contacted: "2026-12-14T15:15:00Z" },
        { week: "this", received: "2026-12-15T15:00:00Z", contacted: null },
      ],
      weekdays,
    );
    expect(f.this).toEqual({ median: 0.5, contacted: 3, total: 4 });
    expect(f.last).toEqual({ median: 2, contacted: 1, total: 1 });
    expect(firstContact([], weekdays).this).toEqual({ median: null, contacted: 0, total: 0 });
  });

  it("shows hours with one decimal under ten, whole hours from there", () => {
    expect(formatHours(0.25)).toBe("0.3");
    expect(formatHours(2)).toBe("2");
    expect(formatHours(12.6)).toBe("13");
  });
});
