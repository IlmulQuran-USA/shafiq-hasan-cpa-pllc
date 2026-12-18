import { describe, expect, it } from "vitest";
import { clockText } from "@/lib/admin/clock";
import { adminText } from "@/lib/admin/text";

const patterns = adminText.dashboard.clock.value;

describe("the Dashboard's clock: the viewer's own date, time with seconds, and zone, in two lines", () => {
  it("reads as the owner asked: weekday, date and time with seconds; then the zone and its offset", () => {
    // 13:19:42 UTC is 7:19:42 PM in Dhaka (GMT+6).
    expect(clockText(new Date("2026-12-18T13:19:42Z"), "Asia/Dhaka", patterns)).toEqual([
      "Fri, Dec 18, 2026 · 7:19:42 PM",
      "Asia/Dhaka (GMT+6)",
    ]);
  });

  it("follows the zone it is given: the same moment in Texas and in Toronto", () => {
    const at = new Date("2026-12-18T03:49:05Z");
    expect(clockText(at, "America/Chicago", patterns)).toEqual(["Thu, Dec 17, 2026 · 9:49:05 PM", "America/Chicago (GMT-6)"]);
    expect(clockText(at, "America/Toronto", patterns)).toEqual(["Thu, Dec 17, 2026 · 10:49:05 PM", "America/Toronto (GMT-5)"]);
  });

  it("writes a zone's underscores as spaces; UTC keeps its offset as Intl writes it; seconds keep two digits", () => {
    const at = new Date("2026-07-04T15:05:00Z");
    expect(clockText(at, "America/New_York", patterns)).toEqual(["Sat, Jul 4, 2026 · 11:05:00 AM", "America/New York (GMT-4)"]);
    const [time, zone] = clockText(at, "UTC", patterns);
    expect(time).toBe("Sat, Jul 4, 2026 · 3:05:00 PM");
    expect(zone).toMatch(/^UTC \(GMT(\+0)?\)$/);
  });
});
