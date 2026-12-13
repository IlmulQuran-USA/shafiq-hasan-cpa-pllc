import type { Database } from "@/lib/supabase/database.types";
import { auditDetail, type AuditDetail, type Names } from "./audit-detail";
import type { LeadStatus } from "./format";
import { adminText } from "./text";

/*
 * The leads as a CSV file for Excel or Google Sheets (docs/04-ARCHITECTURE.md "Admin").
 * - Every cell is quoted; a quote inside is doubled.
 * - Formula injection: a cell that starts with = + - @ or a tab or carriage return
 *   would be run as a formula by a spreadsheet. Such a cell gets a leading ' so it is
 *   shown as text (owner decision D6: a phone number like +1 214… shows the ' too).
 * - UTF-8 with a byte-order mark, CRLF line ends: Excel opens it with the right letters.
 * - The lead's id first, so a row can be matched to /admin/leads/<id> and the audit log.
 * - Received as 2026-12-09 14:03, Central time: a spreadsheet sorts and reads it as a date.
 */

/**
 * A lead as admin_export gives it. Its "staff_note" is the lead's carried-over note: the
 * single note of the Phase 5 admin, kept as the first note of its timeline when the
 * column was retired (Stage 8), so the file has the same columns as before.
 */
export type ExportLead = Database["public"]["Tables"]["leads"]["Row"] & { staff_note: string | null };
type Lead = ExportLead;

export const CSV_COLUMNS = [
  "id",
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

const CENTRAL = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Chicago",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** 2026-12-09 14:03 in Central time (spec §5). */
export function csvWhen(iso: string): string {
  const p = Object.fromEntries(CENTRAL.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

export function csvCell(value: string | null | undefined): string {
  let v = value ?? "";
  if (RISKY_START.test(v)) v = `'${v}`;
  return `"${v.replace(/"/g, '""')}"`;
}

function display(lead: Lead, column: (typeof CSV_COLUMNS)[number]): string | null {
  const value = lead[column];
  switch (column) {
    case "created_at":
      return csvWhen(lead.created_at);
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

/* ── The Audit log as a CSV file (docs/admin-v2-plan.md L10), with the same cell rules ── */

export type AuditCsvRow = {
  at: string;
  action: string;
  detail: AuditDetail;
  lead_id: string | null;
  staff_name: string | null;
};

/** When, Person, Action, Detail (in the page's words), Lead ID; newest first, as given. */
export function auditCsv(rows: readonly AuditCsvRow[], names: Names = new Map()): string {
  const h = adminText.owner.audit_export.headers;
  const actions = adminText.actions as Record<string, string>;
  const lines = [[h.at, h.person, h.action, h.detail, h.lead].map(csvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        csvWhen(r.at),
        r.staff_name ?? adminText.audit.unknown,
        actions[r.action] ?? r.action,
        auditDetail(r.action, r.detail, names),
        r.lead_id,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `﻿${lines.join("\r\n")}\r\n`;
}

/** audit-log-2026-12-11.csv, Central time. */
export function auditFileName(now = new Date()) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(now);
  return `${adminText.owner.audit_export.file}-${day}.csv`;
}
