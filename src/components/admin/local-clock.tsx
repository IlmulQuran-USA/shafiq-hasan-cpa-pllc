"use client";

import { useSyncExternalStore } from "react";
import { clockText } from "@/lib/admin/clock";

/*
 * The Dashboard's "Your time" (admin polish 5): the viewer's own date, time and time zone,
 * from the browser (Intl), updated each minute. The server renders nothing (its snapshot is
 * null), so the page and the browser never disagree while it hydrates; no outside request.
 * The lists and charts stay in Central time.
 */

const MINUTE = 60_000;
/** The minute now: the same value for every read within one minute, as React requires. */
const minuteNow = () => Math.floor(Date.now() / MINUTE);
const onServer = () => null;

/** Wake at the start of each minute, and when the tab is shown again (timers sleep in the background). */
function subscribe(onChange: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  const next = () => {
    timer = setTimeout(
      () => {
        onChange();
        next();
      },
      MINUTE - (Date.now() % MINUTE) + 50,
    );
  };
  next();
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

export function LocalClock({ label, pattern }: { label: string; pattern: string }) {
  const minute = useSyncExternalStore(subscribe, minuteNow, onServer);
  if (minute === null) return null;
  const at = new Date(minute * MINUTE);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return (
    <p className="adm-clock">
      <span className="adm-clock-label">{label}</span>
      <time className="adm-clock-value" dateTime={at.toISOString()}>
        {clockText(at, zone, pattern)}
      </time>
    </p>
  );
}
