import { describe, expect, it } from "vitest";
import { byDay, formatDayHead, formatTime } from "@/lib/admin/format";

/* Admin v3 C: the timeline, My activity and the Audit log are grouped by the firm's day. */
describe("byDay", () => {
  it("groups by the Central-time day, in the order given, one group per day", () => {
    const rows = [
      { at: "2026-12-17T15:00:00Z" }, // 9:00 AM Dec 17 in Texas
      { at: "2026-12-17T05:59:00Z" }, // 11:59 PM Dec 16 in Texas
      { at: "2026-12-16T06:00:00Z" }, // 12:00 AM Dec 16 in Texas
      { at: "2026-12-15T20:00:00Z" },
    ];
    const days = byDay(rows, (r) => r.at);
    expect(days.map((d) => d.key)).toEqual(["2026-12-17", "2026-12-16", "2026-12-15"]);
    expect(days.map((d) => d.rows.length)).toEqual([1, 2, 1]);
    expect(days[0].head).toBe("Thursday, December 17, 2026");
  });

  it("no rows, no days", () => {
    expect(byDay([], () => "")).toEqual([]);
  });

  it("a day heading and a time in Central time", () => {
    expect(formatDayHead("2026-07-04T04:30:00Z")).toBe("Friday, July 3, 2026");
    expect(formatTime("2026-12-17T15:04:00Z").replace(/\s/g, " ")).toBe("9:04 AM");
  });
});
