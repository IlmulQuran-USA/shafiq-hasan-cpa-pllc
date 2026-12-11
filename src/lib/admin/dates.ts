/*
 * Calendar days for follow-ups (docs/admin-v2-plan.md C4, L6). A follow-up is a date in
 * the firm's time zone (America/Chicago): the database gives "today" there, and these
 * helpers count from it, so the server's own time zone never matters.
 */

const DAY_MS = 86_400_000;
const parse = (day: string) => new Date(`${day}T12:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** `day` plus `n` calendar days, as YYYY-MM-DD. */
export function addDays(day: string, n: number) {
  return iso(new Date(parse(day).getTime() + n * DAY_MS));
}

/**
 * The next business day after `day`: Monday to Friday (the firm's office hours in
 * content/site.json). Friday, Saturday and Sunday lead to Monday. Firm holidays (L9)
 * come with the dashboard in Stage 7; until then the list is empty.
 */
export function nextBusinessDay(day: string) {
  let next = addDays(day, 1);
  while ([0, 6].includes(parse(next).getUTCDay())) next = addDays(next, 1);
  return next;
}

const SHORT = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
const MEDIUM = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", dateStyle: "medium" });

/** "Mon, Dec 14" for a calendar day. */
export const formatDayShort = (day: string) => SHORT.format(parse(day));
/** "Dec 14, 2026" for a calendar day. */
export const formatDay = (day: string) => MEDIUM.format(parse(day));
