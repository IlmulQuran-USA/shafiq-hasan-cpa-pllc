import { describe, expect, it } from "vitest";
import { clockText } from "@/lib/admin/clock";
import { adminText } from "@/lib/admin/text";

const pattern = adminText.dashboard.clock.value;

describe("the Dashboard's clock: the viewer's own date, time and zone", () => {
  it("reads as the owner asked: weekday, date, time, zone and its offset", () => {
    // 03:49 UTC is 9:49 AM in Dhaka (GMT+6).
    expect(clockText(new Date("2026-12-18T03:49:00Z"), "Asia/Dhaka", pattern)).toBe(
      "Fri, Dec 18, 2026 · 9:49 AM · Asia/Dhaka (GMT+6)",
    );
  });

  it("follows the zone it is given: the same moment in Texas and in Toronto", () => {
    const at = new Date("2026-12-18T03:49:00Z");
    expect(clockText(at, "America/Chicago", pattern)).toBe("Thu, Dec 17, 2026 · 9:49 PM · America/Chicago (GMT-6)");
    expect(clockText(at, "America/Toronto", pattern)).toBe("Thu, Dec 17, 2026 · 10:49 PM · America/Toronto (GMT-5)");
  });

  it("writes a zone's underscores as spaces; UTC keeps its offset as Intl writes it", () => {
    const at = new Date("2026-07-04T15:05:00Z");
    expect(clockText(at, "America/New_York", pattern)).toBe("Sat, Jul 4, 2026 · 11:05 AM · America/New York (GMT-4)");
    expect(clockText(at, "UTC", pattern)).toMatch(/^Sat, Jul 4, 2026 · 3:05 PM · UTC \(GMT(\+0)?\)$/);
  });
});
