import type { LeadStatus, Outcome } from "@/lib/admin/format";
import type { Json } from "@/lib/supabase/database.types";

/*
 * What admin_leads and admin_lead return (supabase/migrations/20261210193035_admin_v2_leads.sql),
 * and the one timeline of a lead: its notes and its history, newest first.
 */

export type Member = { user_id: string; name: string };
export type Due = "today" | "overdue" | null;

export type ListRow = {
  id: string;
  created_at: string;
  form: string;
  first_name: string;
  last_name: string | null;
  company: string | null;
  email: string | null;
  phone: string | null;
  service: string | null;
  status: LeadStatus;
  outcome: Outcome | "not_recorded" | null;
  assigned_to: string | null;
  assignee: string | null;
  follow_up_on: string | null;
  due: Due;
  /** An earlier request has the same email or phone number. */
  before: boolean;
};

export type LeadsList = {
  rows: ListRow[];
  total: number;
  today: string;
  people: Member[];
  services: string[];
  /** Admin v3 C: per status, the leads that match every other filter. Absent before
      20261217161123_leads_status_counts.sql is pushed: the pills then show no numbers. */
  by_status?: Partial<Record<LeadStatus, number>>;
};

export type NoteKind = "note" | "no_answer" | "voicemail" | "emailed" | "spoke" | "carried_over";
export type Note = {
  id: number;
  at: string;
  kind: NoteKind;
  body: string | null;
  author_id: string | null;
  author: string | null;
};
export type HistoryRow = {
  at: string;
  action: string;
  detail: Json;
  user_id: string | null;
  staff_name: string | null;
};

export type LeadFull = {
  lead: {
    id: string;
    created_at: string;
    form: string;
    first_name: string;
    last_name: string | null;
    company: string | null;
    email: string | null;
    phone: string | null;
    preferred_contact: string | null;
    industry: string | null;
    service: string | null;
    best_time: string | null;
    heard_from: string | null;
    wants_updates: boolean;
    message: string | null;
    status: LeadStatus;
    outcome: Outcome | "not_recorded" | null;
    assigned_to: string | null;
    assignee: string | null;
    follow_up_on: string | null;
    closed_at: string | null;
    due: Due;
  };
  today: string;
  notes: Note[];
  history: HistoryRow[];
  others: { id: string; created_at: string; status: LeadStatus; form: string }[];
  people: Member[];
};

export type TimelineItem =
  | { type: "note"; at: string; note: Note }
  /** `times`: views in a row by the same person, shown as one line (the newest time). */
  | { type: "history"; at: string; row: HistoryRow; times: number };

/**
 * Notes and history in one list, newest first (I, checklist 2.15: every action on the
 * lead, by anyone). A note's own log row (note_added, contact_logged) is left out: the
 * note itself is the entry. Views in a row by the same person become one line with a
 * count, since each change reloads the page and logs a view. At the same moment a note
 * comes before the change it came with, as both were written in one click.
 */
export function timeline(notes: Note[], history: HistoryRow[]): TimelineItem[] {
  const items: TimelineItem[] = [
    ...notes.map((note) => ({ type: "note" as const, at: note.at, note })),
    ...history
      .filter((row) => !["note_added", "contact_logged"].includes(row.action))
      .map((row) => ({ type: "history" as const, at: row.at, row, times: 1 })),
  ];
  const ms = (iso: string) => new Date(iso).getTime();
  // Stable sort: within each source the order from the database stays.
  items.sort((a, b) => ms(b.at) - ms(a.at) || (a.type === b.type ? 0 : a.type === "note" ? -1 : 1));
  const merged: TimelineItem[] = [];
  for (const item of items) {
    const last = merged.at(-1);
    if (
      item.type === "history" &&
      item.row.action === "view_lead" &&
      last?.type === "history" &&
      last.row.action === "view_lead" &&
      last.row.user_id === item.row.user_id
    ) {
      last.times += 1;
    } else {
      merged.push(item);
    }
  }
  return merged;
}
