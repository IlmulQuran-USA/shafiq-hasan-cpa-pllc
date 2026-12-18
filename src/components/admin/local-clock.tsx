"use client";

import { useSyncExternalStore } from "react";
import { clockText, type ClockPatterns } from "@/lib/admin/clock";

/*
 * The Dashboard's clock (admin polish 5; admin polish 2, item 4): the viewer's own date and
 * time, ticking each second, and their time zone, from the browser (Intl). The server
 * renders nothing (its snapshot is null), so the page and the browser never disagree while
 * it hydrates; no outside request. Kept cheap: one timer, set for the start of each second;
 * none while the tab is hidden; only the time's text changes. No live region, so a screen
 * reader does not announce each second. The lists and charts stay in Central time.
 */

const SECOND = 1000;
/** The second now: the same value for every read within one second, as React requires. */
const secondNow = () => Math.floor(Date.now() / SECOND);
const onServer = () => null;

function subscribe(onChange: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(tick, SECOND - (Date.now() % SECOND) + 20);
  };
  const tick = () => {
    onChange();
    schedule();
  };
  // Hidden: no timer at all. Shown again: the right time at once, then each second.
  const visibility = () => {
    if (document.hidden) clearTimeout(timer);
    else tick();
  };
  if (!document.hidden) schedule();
  document.addEventListener("visibilitychange", visibility);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", visibility);
  };
}

/** Our own line icons (the admin's 24-unit, 1.8px style), drawn here to keep the script small. */
function LineIcon({ paths }: { paths: string[] }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="adm-clock-icon"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
const CLOCK = ["M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z", "M12 8v4.5l3 2"];
const GLOBE = [
  "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z",
  "M4 12h16",
  "M12 4c2.1 2.2 3.2 4.9 3.2 8s-1.1 5.8-3.2 8c-2.1-2.2-3.2-4.9-3.2-8s1.1-5.8 3.2-8z",
];

export function LocalClock({ patterns }: { patterns: ClockPatterns }) {
  const second = useSyncExternalStore(subscribe, secondNow, onServer);
  if (second === null) return null;
  const at = new Date(second * SECOND);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const [when, where] = clockText(at, zone, patterns);
  return (
    <p className="adm-clock">
      <span className="adm-clock-line">
        <LineIcon paths={CLOCK} />
        <time className="adm-clock-time" dateTime={at.toISOString()}>
          {when}
        </time>
      </span>
      <span className="adm-clock-line adm-clock-zone">
        <LineIcon paths={GLOBE} />
        <span>{where}</span>
      </span>
    </p>
  );
}
