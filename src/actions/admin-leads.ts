"use server";

import { redirect } from "next/navigation";
import { isStatus, isUuid, NOTE_MAX } from "@/lib/admin/format";
import { staffOrNull } from "@/lib/admin/guard";

/*
 * The one change staff can make to a lead: its status and staff note
 * (docs/04-ARCHITECTURE.md "Admin"). The guard runs first; the database checks again
 * (admin_update_lead refuses anyone who is not staff at aal2) and its trigger writes
 * the audit rows. Logs carry the error code only, never the note.
 */

export type LeadFormState = { error?: "status" | "note_long" | "missing" | "unavailable"; n: number } | null;

export async function updateLeadAction(prev: LeadFormState, form: FormData): Promise<LeadFormState> {
  const n = (prev?.n ?? 0) + 1;
  const id = form.get("id");
  const status = form.get("status");
  const rawNote = form.get("staff_note");
  const note = typeof rawNote === "string" ? rawNote.replace(/\r\n/g, "\n") : "";

  let staff;
  try {
    staff = await staffOrNull();
  } catch {
    return { error: "unavailable", n };
  }
  if (!staff) redirect("/admin/login?notice=timed-out");
  if (!isUuid(id)) return { error: "missing", n };
  if (!isStatus(status)) return { error: "status", n };
  if (note.trim().length > NOTE_MAX) return { error: "note_long", n };

  const { data, error } = await staff.supabase.rpc("admin_update_lead", {
    p_id: id,
    p_status: status,
    p_staff_note: note.trim() === "" ? null : note.trim(),
  });
  if (error) {
    console.warn(`[admin] update-lead failed (${String(error.code ?? "rpc").slice(0, 20)})`);
    return { error: "unavailable", n };
  }
  if (data !== true) return { error: "missing", n };
  redirect(`/admin/leads/${id}?saved=1`);
}
