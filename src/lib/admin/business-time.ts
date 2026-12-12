import site from "../../../content/site.json";

/*
 * Office time in the firm's time zone (docs/admin-v2-plan.md C11, L5, L9). The office
 * hours come from content/site.json `business.hours_schema` (schema.org openingHours,
 * "Mo-Fr 09:00-17:00"), the firm's closed days from `business.holidays` (L9, empty by
 * default). Everything is computed in America/Chicago, so daylight-saving changes and
 * the server's own time zone never matter. The database stays simple: it gets the
 * resulting instants and dates.
 */

export const FIRM_TZ = "America/Chicago";
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
/** One business day: 8 office hours after the lead arrived (N-D3). */
export const BUSINESS_DAY_MS = 8 * HOUR_MS;

/** Office hours per weekday (0 = Sunday), in minutes after midnight, local time. */
export type Schedule = Map<number, { open: number; close: number }[]>;

const DAY_CODES = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/**
 * "Mo-Fr 09:00-17:00", "Mo-Fr 09:00-12:00,13:00-17:00; Sa 10:00-14:00" and the like.
 * An entry that cannot be read is left out (the content check owns the format).
 */
export function parseHours(spec: string): Schedule {
  const schedule: Schedule = new Map();
  for (const part of spec.split(/\s*;\s*/)) {
    const m =
      /^([A-Z][a-z](?:-[A-Z][a-z])?(?:,[A-Z][a-z](?:-[A-Z][a-z])?)*)\s+(\d{2}:\d{2}-\d{2}:\d{2}(?:,\d{2}:\d{2}-\d{2}:\d{2})*)$/.exec(
        part.trim(),
      );
    if (!m) continue;
    const days = new Set<number>();
    for (const range of m[1].split(",")) {
      const [a, b = a] = range.split("-").map((c) => DAY_CODES.indexOf(c));
      if (a < 0 || b < 0) continue;
      for (let d = a; ; d = (d + 1) % 7) {
        days.add(d);
        if (d === b) break;
      }
    }
    const spans = m[2].split(",").map((s) => {
      const [o, c] = s.split("-");
      return { open: minutes(o), close: minutes(c) };
    });
    for (const d of days) {
      const list = [...(schedule.get(d) ?? []), ...spans.filter((s) => s.close > s.open)];
      schedule.set(
        d,
        list.sort((x, y) => x.open - y.open),
      );
    }
  }
  return schedule;
}

export type OfficeCalendar = { schedule: Schedule; holidays: ReadonlySet<string> };

/** The firm's own calendar, from content/site.json. */
export const FIRM_CALENDAR: OfficeCalendar = {
  schedule: parseHours(site.business.hours_schema),
  holidays: new Set(site.business.holidays),
};

const parseDay = (day: string) => new Date(`${day}T12:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => iso(new Date(parseDay(day).getTime() + n * DAY_MS));
const weekday = (day: string) => parseDay(day).getUTCDay();

const PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: FIRM_TZ,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function local(at: Date) {
  const p = Object.fromEntries(PARTS.formatToParts(at).map((x) => [x.type, x.value]));
  return {
    day: `${p.year}-${p.month}-${p.day}`,
    ms: Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second),
  };
}

/** The calendar day in Chicago at an instant. */
export const firmDay = (at: Date) => local(at).day;

/** The instant of a wall-clock time in Chicago (minutes after midnight on `day`). */
export function firmInstant(day: string, mins: number): Date {
  const wall = parseDay(day).getTime() - 12 * HOUR_MS + mins * 60_000;
  // The offset at a first guess, then at the corrected time (right across DST changes).
  let at = wall;
  for (let i = 0; i < 2; i++) at = wall - (local(new Date(at)).ms - at);
  return new Date(at);
}

/** A day the office is open: it has office hours and is not one of the firm's holidays. */
export function isBusinessDay(day: string, cal: OfficeCalendar = FIRM_CALENDAR) {
  return (cal.schedule.get(weekday(day))?.length ?? 0) > 0 && !cal.holidays.has(day);
}

function officeSpans(day: string, cal: OfficeCalendar) {
  if (!isBusinessDay(day, cal)) return [];
  return (cal.schedule.get(weekday(day)) ?? []).map((s) => ({
    from: firmInstant(day, s.open).getTime(),
    to: firmInstant(day, s.close).getTime(),
  }));
}

/** Office time between two instants, in milliseconds (0 when `to` is not after `from`). */
export function officeMsBetween(from: Date, to: Date, cal: OfficeCalendar = FIRM_CALENDAR): number {
  const a = from.getTime();
  const b = to.getTime();
  if (b <= a) return 0;
  let total = 0;
  const last = firmDay(to);
  for (let day = firmDay(from), n = 0; day <= last && n < 800; day = addDays(day, 1), n++) {
    for (const s of officeSpans(day, cal)) total += Math.max(0, Math.min(b, s.to) - Math.max(a, s.from));
  }
  return total;
}

/**
 * The instant `ms` of office time before `now`: a lead received before it has waited
 * longer than that in office hours. With `BUSINESS_DAY_MS` it is the cutoff of "New for
 * more than one business day" (C11). Looks back at most 60 days.
 */
export function officeTimeBefore(now: Date, ms: number, cal: OfficeCalendar = FIRM_CALENDAR): Date {
  let left = ms;
  const t = now.getTime();
  for (let day = firmDay(now), n = 0; n < 60; day = addDays(day, -1), n++) {
    for (const s of officeSpans(day, cal).reverse()) {
      const end = Math.min(s.to, t);
      if (end <= s.from) continue;
      if (end - s.from >= left) return new Date(end - left);
      left -= end - s.from;
    }
  }
  return new Date(t - 60 * DAY_MS);
}

/**
 * The next business day after `day` (weekends and the firm's holidays skipped). The
 * follow-up buttons use it, so a follow-up is never set for a day the office is closed
 * and "Due today" never falls on one (L9).
 */
export function nextBusinessDay(day: string, cal: OfficeCalendar = FIRM_CALENDAR) {
  let next = addDays(day, 1);
  for (let n = 0; n < 31 && !isBusinessDay(next, cal); n++) next = addDays(next, 1);
  return next;
}

/** Monday of the week that holds `day`. */
export const weekStart = (day: string) => addDays(day, -((weekday(day) + 6) % 7));

/** The median of a list of numbers (null for an empty list). */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((x, y) => x - y);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
