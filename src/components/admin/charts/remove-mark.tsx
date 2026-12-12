"use client";

/*
 * A client component on purpose, with no state and no effect: the Dashboard's page streams,
 * and React may send a large server-rendered tree in parts. A part that arrives later
 * inside an <svg> is parked in <svg style="display:none">, which the admin's CSP (no
 * 'unsafe-inline' for styles) refuses, once per part. A client component gets plain data
 * (numbers, words, links) and draws the whole <svg> in one go on the server, so the page
 * can only pause around it, in HTML, where React parks parts in <div hidden>.
 * Admin pages only; nothing here reaches a public page.
 */

/** The cross on a filter chip; a client component for the reason above. */
export function RemoveMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}
