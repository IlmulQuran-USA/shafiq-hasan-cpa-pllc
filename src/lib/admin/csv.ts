import type { Database } from "@/lib/supabase/database.types";
import { formatWhen, type LeadStatus } from "./format";
import { adminText } from "./text";

/*
 * The leads as a CSV file for Excel or Google Sheets (docs/04-ARCHITECTURE.md "Admin").
 * - Every cell is quoted; a quote inside is doubled.
 * - Formula injection: a cell that starts with = + - @ or a tab or carriage return
 *   would be run as a formula by a spreadsheet. Such a cell gets a leading ' so it is
 *   shown as text (owner decision D6: a phone number like +1 214… shows the ' too).
 * - UTF-8 with a byte-order mark, CRLF line ends: Excel opens it with the right letters.
 */

type Lead = Database["public"]["Tables"]["leads"]["Row"];

export const CSV_COLUMNS = [
  "created_at",
  "form",
  "first_name",
  "last_name",
  "company",
  "email",
  "phone",
  "preferred_contact",
  "industry",
  "service",
  "best_time",
  "heard_from",
  "wants_updates",
  "message",
  "status",
  "staff_note",
] as const satisfies readonly (keyof Lead)[];

const RISKY_START = /^[=+\-@\t\r]/;

export function csvCell(value: string | null | undefined): string {
  let v = value ?? "";
  if (RISKY_START.test(v)) v = `'${v}`;
  return `"${v.replace(/"/g, '""')}"`;
}

function display(lead: Lead, column: (typeof CSV_COLUMNS)[number]): string | null {
  const value = lead[column];
  switch (column) {
    case "created_at":
      return formatWhen(lead.created_at);
    case "form":
      return (adminText.forms as Record<string, string>)[lead.form] ?? lead.form;
    case "status":
      return (adminText.statuses as Record<LeadStatus, string>)[lead.status] ?? lead.status;
    case "wants_updates":
      return lead.wants_updates ? adminText.lead.yes : adminText.lead.no;
    default:
      return value === null || value === undefined ? null : String(value);
  }
}

export function leadsCsv(leads: readonly Lead[]): string {
  const headers = adminText.export.headers as Record<string, string>;
  const lines = [CSV_COLUMNS.map((c) => csvCell(headers[c])).join(",")];
  for (const lead of leads) lines.push(CSV_COLUMNS.map((c) => csvCell(display(lead, c))).join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
}

/** leads-2026-12-09.csv (or leads-new-2026-12-09.csv for a filtered export), Central time. */
export function csvFileName(status: LeadStatus | null, now = new Date()) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(now);
  return `${adminText.export.file}${status ? `-${status}` : ""}-${day}.csv`;
}
