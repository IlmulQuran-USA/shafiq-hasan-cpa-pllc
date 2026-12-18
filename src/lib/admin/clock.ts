/** The clock's two lines, as written in content/admin.json (dashboard.clock.value). */
export type ClockPatterns = { time: string; zone: string };

/**
 * The Dashboard's clock (admin polish 5; admin polish 2, item 4): the viewer's own date and
 * time with seconds, then their time zone, in two lines: "Fri, Dec 18, 2026 · 7:19:42 PM"
 * and "Asia/Dhaka (GMT+6)". Read in the browser with Intl (LocalClock), so staff in any
 * country see their own; nothing here runs on the server for the page. A zone's
 * underscores read as spaces ("America/New York").
 */
export function clockText(at: Date, timeZone: string, patterns: ClockPatterns): [string, string] {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone, ...options });
  const date = part({ weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(at);
  const time = part({ hour: "numeric", minute: "2-digit", second: "2-digit" }).format(at);
  const offset =
    part({ timeZoneName: "shortOffset" })
      .formatToParts(at)
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const vars: Record<string, string> = { date, time, zone: timeZone.replace(/_/g, " "), offset };
  const fill = (pattern: string) => pattern.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
  return [fill(patterns.time), fill(patterns.zone)];
}
