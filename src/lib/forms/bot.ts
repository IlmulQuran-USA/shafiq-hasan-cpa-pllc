import { MIN_FILL_MS } from "./limits";

/** The hidden fields every variant sends besides the lead itself. */
export interface Envelope {
  /** Honeypot `website`: people never see it, so it must be an empty string. */
  website?: unknown;
  /** `Date.now()` in the browser when the form was shown. */
  started?: unknown;
}

/** Honeypot filled, no start time, or sent in under 3 seconds: treat as a bot (docs/04). */
export function looksLikeBot(envelope: Envelope, now: number): boolean {
  if (envelope.website !== "") return true;
  const started = envelope.started;
  if (typeof started !== "number" || !Number.isFinite(started)) return true;
  return now - started < MIN_FILL_MS;
}
