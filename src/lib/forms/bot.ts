import { MIN_FILL_MS } from "./limits";

/** The hidden fields every variant sends besides the lead itself. */
export interface Envelope {
  /** Honeypot `website`: people never see it, so it must be an empty string. */
  website?: unknown;
  /**
   * How long the form was on screen before it was sent, in milliseconds, measured in
   * the browser with `performance.now()`. A duration, not a clock time: a visitor
   * whose computer clock is wrong is not mistaken for a bot.
   */
  elapsed?: unknown;
}

/** Honeypot filled, no fill time, or sent in under 3 seconds: treat as a bot (docs/04). */
export function looksLikeBot(envelope: Envelope): boolean {
  if (envelope.website !== "") return true;
  const elapsed = envelope.elapsed;
  if (typeof elapsed !== "number" || !Number.isFinite(elapsed)) return true;
  return elapsed < MIN_FILL_MS;
}
