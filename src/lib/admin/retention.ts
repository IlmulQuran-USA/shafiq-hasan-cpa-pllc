/*
 * The retention rule (docs/admin-v2-plan.md P4): how long the website keeps a form
 * request. The database is the judge and does the deleting
 * (supabase/migrations/20261215111104_after_v2_retention.sql); this module only reads
 * its answer for the Settings page.
 */

/** The choices on the Settings page: off, or the months a lead is kept. */
export const RETENTION_CHOICES = ["off", "12", "24", "36"] as const;
export type RetentionChoice = (typeof RETENTION_CHOICES)[number];

export const isRetentionChoice = (v: unknown): v is RetentionChoice =>
  RETENTION_CHOICES.includes(v as RetentionChoice);

/** What an owner sees: the rule, the next run's day and number, the oldest lead's received time. */
export type RetentionState = {
  choice: RetentionChoice;
  nextDay: string | null;
  nextRun: number;
  oldestReceived: string | null;
};

const isDay = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 200;

/** The answer of settings_retention, or null when it is not one. */
export function readRetention(data: unknown): RetentionState | null {
  if (!data || typeof data !== "object") return null;
  const r = data as Record<string, unknown>;
  if (!(r.months === null || typeof r.months === "number")) return null;
  const choice = r.months === null ? "off" : String(r.months);
  if (!isRetentionChoice(choice)) return null;
  if (!(r.next_day === null || isDay(r.next_day)) || !isCount(r.next_run))
    return null;
  if (
    choice === "off"
      ? r.next_day !== null || r.next_run !== 0
      : r.next_day === null
  )
    return null;
  const oldest = r.oldest_received;
  if (!(
    oldest === null ||
    (typeof oldest === "string" && !Number.isNaN(Date.parse(oldest)))
  ))
    return null;
  return {
    choice,
    nextDay: (r.next_day as string | null) ?? null,
    nextRun: r.next_run,
    oldestReceived: oldest,
  };
}
