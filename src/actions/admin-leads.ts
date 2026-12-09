"use server";

import { redirect } from "next/navigation";
import { maxLength, object, overwrite, refine, string } from "zod/mini";
import { isStatus, isUuid, type LeadStatus, NOTE_MAX } from "@/lib/admin/format";
import { staffOrNull } from "@/lib/admin/guard";
import { rpcCode } from "@/lib/admin/access";
import { TIMED_OUT } from "@/lib/admin/http";

/*
 * The one change staff can make to a lead: its status and staff note
 * (docs/04-ARCHITECTURE.md "Admin"). The guard runs first; the database checks again
 * (admin_update_lead refuses anyone who is not staff at aal2) and its trigger writes
 * the audit rows. Logs carry the error code only, never the note.
 */

export type LeadFormState = { error?: "status" | "note_long" | "missing" | "unavailable"; n: number } | null;

/** The form's three fields, checked on the server (CLAUDE.md §5: Zod on every form). */
const LeadUpdate = object({
  id: string().check(refine(isUuid)),
  status: string().check(refine(isStatus)),
  // Windows line breaks count as one character, as in the database's length check.
  staff_note: string().check(
    overwrite((v) => v.replace(/\r\n?/g, "\n").trim()),
    maxLength(NOTE_MAX),
  ),
});
const FIELD_ERROR = { id: "missing", status: "status", staff_note: "note_long" } as const;

export async function updateLeadAction(prev: LeadFormState, form: FormData): Promise<LeadFormState> {
  const n = (prev?.n ?? 0) + 1;

  let staff;
  try {
    staff = await staffOrNull();
  } catch {
    return { error: "unavailable", n };
  }
  if (!staff) redirect(TIMED_OUT);

  const parsed = LeadUpdate.safeParse({
    id: form.get("id"),
    status: form.get("status"),
    staff_note: form.get("staff_note") ?? "",
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0] as keyof typeof FIELD_ERROR | undefined;
    return { error: (field && FIELD_ERROR[field]) || "missing", n };
  }
  const { id, staff_note: note } = parsed.data;
  const status = parsed.data.status as LeadStatus; // checked by isStatus above

  const { data, error } = await staff.supabase.rpc("admin_update_lead", {
    p_id: id,
    p_status: status,
    p_staff_note: note === "" ? null : note,
  });
  if (error) {
    console.warn(`[admin] update-lead failed (${rpcCode(error)})`);
    return { error: "unavailable", n };
  }
  if (data !== true) return { error: "missing", n };
  redirect(`/admin/leads/${id}?saved=1`);
}
