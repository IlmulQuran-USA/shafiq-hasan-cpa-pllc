/**
 * The Dashboard's clock (docs/admin-v3-plan.md, admin polish 5): the viewer's own date, time
 * and time zone, "Fri, Dec 18, 2026 · 9:49 AM · Asia/Dhaka (GMT+6)". Read in the browser
 * with Intl (LocalClock), so staff in any country see their own; nothing here runs on the
 * server for the page. A zone's underscores read as spaces ("America/New York").
 */
export function clockText(at: Date, timeZone: string, pattern: string) {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone, ...options });
  const date = part({ weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(at);
  const time = part({ hour: "numeric", minute: "2-digit" }).format(at);
  const offset =
    part({ timeZoneName: "shortOffset" })
      .formatToParts(at)
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const vars: Record<string, string> = { date, time, zone: timeZone.replace(/_/g, " "), offset };
  return pattern.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
}
