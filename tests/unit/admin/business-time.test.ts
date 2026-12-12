import { describe, expect, it } from "vitest";
import {
  BUSINESS_DAY_MS,
  firmDay,
  firmInstant,
  isBusinessDay,
  median,
  nextBusinessDay,
  officeMsBetween,
  officeTimeBefore,
  parseHours,
  weekStart,
  type OfficeCalendar,
} from "@/lib/admin/business-time";

/*
 * Office time for the dashboard (docs/admin-v2-plan.md C11, L5, L9): weekends, evenings,
 * both daylight-saving changes of 2026 (March 8 and November 1) and firm holidays.
 */

const weekdays: OfficeCalendar = { schedule: parseHours("Mo-Fr 09:00-17:00"), holidays: new Set() };
const withHolidays = (...days: string[]): OfficeCalendar => ({ ...weekdays, holidays: new Set(days) });
const at = (iso: string) => new Date(iso);
const HOUR = 3_600_000;

describe("office hours from content/site.json (schema.org openingHours)", () => {
  it("reads day ranges, lists and several spans; skips what it cannot read", () => {
    const s = parseHours("Mo-Fr 09:00-12:00,13:00-17:00; Sa 10:00-14:00; nonsense");
    expect([...s.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(s.get(1)).toEqual([
      { open: 540, close: 720 },
      { open: 780, close: 1020 },
    ]);
    expect(s.get(6)).toEqual([{ open: 600, close: 840 }]);
    expect(parseHours("Sa-Mo 10:00-11:00").has(0)).toBe(true);
  });

  it("the firm's own calendar: Monday to Friday are business days, weekends are not", () => {
    expect(isBusinessDay("2026-12-14")).toBe(true);
    expect(isBusinessDay("2026-12-19")).toBe(false);
    expect(isBusinessDay("2026-12-20")).toBe(false);
  });
});

describe("Chicago wall-clock time", () => {
  it("is UTC-6 in winter and UTC-5 in summer, either side of both changes", () => {
    expect(firmInstant("2026-12-14", 9 * 60).toISOString()).toBe("2026-12-14T15:00:00.000Z");
    expect(firmInstant("2026-07-14", 9 * 60).toISOString()).toBe("2026-07-14T14:00:00.000Z");
    expect(firmInstant("2026-03-06", 9 * 60).toISOString()).toBe("2026-03-06T15:00:00.000Z");
    expect(firmInstant("2026-03-09", 9 * 60).toISOString()).toBe("2026-03-09T14:00:00.000Z");
    expect(firmInstant("2026-10-30", 17 * 60).toISOString()).toBe("2026-10-30T22:00:00.000Z");
    expect(firmInstant("2026-11-02", 9 * 60).toISOString()).toBe("2026-11-02T15:00:00.000Z");
  });

  it("the firm's day, not the server's: 11 pm in Chicago is already tomorrow in UTC", () => {
    expect(firmDay(at("2026-12-15T05:00:00Z"))).toBe("2026-12-14");
  });
});

describe("New for more than one business day: 8 office hours back from now (C11)", () => {
  const cutoff = (now: string, cal = weekdays) => officeTimeBefore(at(now), BUSINESS_DAY_MS, cal).toISOString();

  it("N-D3's own example: a lead at Friday 4 pm is late from Monday 4 pm", () => {
    expect(cutoff("2026-12-14T22:00:00Z")).toBe("2026-12-11T22:00:00.000Z");
    expect(cutoff("2026-12-14T21:59:00Z") < "2026-12-11T22:00:00.000Z").toBe(true);
  });

  it("over a weekend: Monday 10 am → Friday 10 am", () => {
    expect(cutoff("2026-12-14T16:00:00Z")).toBe("2026-12-11T16:00:00.000Z");
  });

  it("in the evening: Tuesday 8 pm → Tuesday 9 am (the whole office day)", () => {
    expect(cutoff("2026-12-16T02:00:00Z")).toBe("2026-12-15T15:00:00.000Z");
  });

  it("on a Saturday: → Friday 9 am", () => {
    expect(cutoff("2026-12-19T18:00:00Z")).toBe("2026-12-18T15:00:00.000Z");
  });

  it("before opening on a Monday: → the Friday before, 9 am", () => {
    expect(cutoff("2026-12-14T13:00:00Z")).toBe("2026-12-11T15:00:00.000Z");
  });

  it("across the spring change: Monday March 9, 1 pm CDT → Friday March 6, 1 pm CST", () => {
    expect(cutoff("2026-03-09T18:00:00Z")).toBe("2026-03-06T19:00:00.000Z");
  });

  it("across the autumn change: Monday November 2, 11 am CST → Friday October 30, 11 am CDT", () => {
    expect(cutoff("2026-11-02T17:00:00Z")).toBe("2026-10-30T16:00:00.000Z");
  });

  it("a firm holiday is skipped (L9): Monday Dec 28, 10 am with Friday Dec 25 closed → Thursday 10 am", () => {
    expect(cutoff("2026-12-28T16:00:00Z", withHolidays("2026-12-25"))).toBe("2026-12-24T16:00:00.000Z");
    expect(cutoff("2026-12-28T16:00:00Z")).toBe("2026-12-25T16:00:00.000Z");
  });
});

describe("office time between two moments (L5, time to first contact)", () => {
  const hours = (a: string, b: string, cal = weekdays) => officeMsBetween(at(a), at(b), cal) / HOUR;

  it("Friday 4 pm to Monday 10 am is 2 office hours", () => {
    expect(hours("2026-12-11T22:00:00Z", "2026-12-14T16:00:00Z")).toBe(2);
  });

  it("a lead sent on Saturday and answered Monday 9:30 waited half an office hour", () => {
    expect(hours("2026-12-12T18:00:00Z", "2026-12-14T15:30:00Z")).toBe(0.5);
  });

  it("evening to next morning: nothing outside office hours counts", () => {
    expect(hours("2026-12-15T01:00:00Z", "2026-12-15T15:45:00Z")).toBe(0.75);
  });

  it("across the spring change the hours are office hours, not clock hours", () => {
    expect(hours("2026-03-06T22:00:00Z", "2026-03-09T15:00:00Z")).toBe(2);
  });

  it("a holiday in between counts nothing; a reversed pair counts 0", () => {
    expect(hours("2026-12-24T22:00:00Z", "2026-12-28T16:00:00Z", withHolidays("2026-12-25"))).toBe(2);
    expect(hours("2026-12-14T16:00:00Z", "2026-12-14T15:00:00Z")).toBe(0);
  });
});

describe("follow-ups: the next business day (L6, L9)", () => {
  it("the next business day skips weekends and holidays", () => {
    expect(nextBusinessDay("2026-12-11", weekdays)).toBe("2026-12-14");
    expect(nextBusinessDay("2026-12-24", withHolidays("2026-12-25"))).toBe("2026-12-28");
    expect(nextBusinessDay("2026-12-15", weekdays)).toBe("2026-12-16");
  });
});

describe("weeks and medians", () => {
  it("a week starts on Monday", () => {
    expect(weekStart("2026-12-16")).toBe("2026-12-14");
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
    expect(weekStart("2026-12-20")).toBe("2026-12-14");
  });

  it("median of odd and even lists; none for an empty one", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});
