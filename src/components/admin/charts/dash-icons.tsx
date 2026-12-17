"use client";

/*
 * The Dashboard's icons: 24px line drawings, decorative (a label always names what they
 * stand for). A client component with no state for the reason in ./column-chart.tsx: an
 * <svg> drawn by a server component on this large, streamed page could arrive in parts.
 */

export type DashIconName =
  | "new"
  | "contacted"
  | "booked"
  | "closed"
  | "total"
  | "first"
  | "up"
  | "down"
  | "same"
  | "visits"
  | "people"
  | "views"
  | "rate"
  | "note"
  | "mail"
  | "download"
  | "trash"
  | "lock"
  | "settings"
  | "assign"
  | "status";

const PATHS: Record<DashIconName, string[]> = {
  // An inbox tray: a lead that came in.
  new: ["M4 13h4l1.5 3h5L16 13h4", "M5.5 6h13L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5z"],
  // A telephone handset.
  contacted: [
    "M6.6 4h2.6l1.3 3.4-1.8 1.2a11 11 0 0 0 4.7 4.7l1.2-1.8 3.4 1.3v2.6a1.6 1.6 0 0 1-1.7 1.6A14.4 14.4 0 0 1 5 5.7 1.6 1.6 0 0 1 6.6 4z",
  ],
  // A calendar page with a tick.
  booked: ["M5 6h14v13H5z", "M5 10h14", "M9 4v4M15 4v4", "M9.5 14.5l1.8 1.8 3.4-3.6"],
  // A circle with a tick.
  closed: ["M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z", "M8.5 12.2l2.3 2.3 4.7-4.8"],
  // Three stacked sheets.
  total: ["M12 4l8 4-8 4-8-4z", "M4 12l8 4 8-4", "M4 16l8 4 8-4"],
  // A clock face.
  first: ["M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z", "M12 8v4.5l3 2"],
  up: ["M12 18V6", "M7 11l5-5 5 5"],
  down: ["M12 6v12", "M7 13l5 5 5-5"],
  same: ["M6 10h12", "M6 14h12"],
  // An arrow through a door: a visit that came in.
  visits: ["M14 4h5v16h-5", "M4 12h10", "M10 8l4 4-4 4"],
  // Two people.
  people: [
    "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    "M3.5 19a5.5 5.5 0 0 1 11 0",
    "M16 5.2a3 3 0 0 1 0 5.6",
    "M17.5 14a5.5 5.5 0 0 1 3 5",
  ],
  // A page.
  views: ["M7 4h7l4 4v12H7z", "M14 4v4h4", "M10 13h5M10 16h5"],
  // A rising line.
  rate: ["M4 18l5-5 4 3 7-8", "M15 8h5v5"],
  // Admin v3 C, the timeline, Activity and Audit log. A pencil on a page: a note.
  note: ["M6 4h8l4 4v5", "M6 4v16h6", "M14 4v4h4", "M14.5 20l5-5-2-2-5 5V20z"],
  // An envelope: an email.
  mail: ["M4 6h16v12H4z", "M4 7l8 6 8-6"],
  // An arrow into a tray: a download.
  download: ["M12 4v10", "M8 10l4 4 4-4", "M5 15v4h14v-4"],
  // A bin: a delete.
  trash: ["M5 7h14", "M10 4h4", "M7 7l1 13h8l1-13", "M10.5 11v5M13.5 11v5"],
  // A padlock: sign-in and security.
  lock: ["M6 11h12v9H6z", "M8.5 11V8a3.5 3.5 0 0 1 7 0v3", "M12 15v2"],
  // Two sliders: a setting.
  settings: ["M5 8h14M5 16h14", "M9 6v4M15 14v4"],
  // A person with a plus: given to someone.
  assign: ["M10 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M4.5 19a5.5 5.5 0 0 1 11 0", "M18 8v6M15 11h6"],
  // Two arrows: a change of status.
  status: ["M5 9h12", "M14 6l3 3-3 3", "M19 15H7", "M10 12l-3 3 3 3"],
};

export function DashIcon({ name, size = 24 }: { name: DashIconName; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
