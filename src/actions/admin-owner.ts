"use server";

import { redirect } from "next/navigation";
import { rpcCode } from "@/lib/admin/access";
import { BULK_MAX, isUuid } from "@/lib/admin/format";
import { staffOrNull } from "@/lib/admin/guard";
import { TIMED_OUT } from "@/lib/admin/http";
import { checkOwnerCode, ownerRpcProblem, readReason, SESSION_ENDED, type OwnerProblem } from "@/lib/admin/owner-step";
import { adminText } from "@/lib/admin/text";

/*
 * Delete leads, owner only (docs/admin-v2-plan.md C6, checklist 3.1 to 3.3): one lead
 * from its page, or the leads ticked in the table (30 at most). The dialog sends the
 * ids, a reason (10 to 300 characters), the confirm word, and a code when the last one
 * is more than 5 minutes old (L2). The order: the guard, the fields, then the code (so a
 * mistake in the form does not use up a code), then admin_delete_leads, which checks the
 * owner and the code's time again and writes one log row per lead through its trigger.
 * Logs carry the error code only, never a reason or a lead's details.
 */

export type OwnerActionState = { error?: OwnerProblem; n: number } | null;

export async function deleteAction(prev: OwnerActionState, form: FormData): Promise<OwnerActionState> {
  const n = (prev?.n ?? 0) + 1;
  let staff;
  try {
    staff = await staffOrNull();
  } catch {
    return { error: "unavailable", n };
  }
  if (!staff) redirect(TIMED_OUT);
  if (staff.role !== "owner") return { error: "refused", n };

  const ids = form.getAll("ids").filter((v): v is string => typeof v === "string");
  if (ids.length < 1 || ids.length > BULK_MAX || !ids.every(isUuid) || new Set(ids).size !== ids.length) {
    return { error: "invalid", n };
  }
  const reason = readReason(form.get("reason"));
  if (!reason) return { error: "reason", n };
  const confirm = form.get("confirm");
  if (typeof confirm !== "string" || confirm.trim().toUpperCase() !== adminText.owner.confirm_word) {
    return { error: "confirm", n };
  }

  let problem;
  try {
    problem = await checkOwnerCode(staff.supabase, form.get("code"));
  } catch {
    problem = "unavailable" as const;
  }
  if (problem === SESSION_ENDED) redirect(TIMED_OUT);
  if (problem) return { error: problem, n };

  const { data, error } = await staff.supabase.rpc("admin_delete_leads", { p_ids: ids, p_reason: reason });
  if (error) {
    const code = rpcCode(error);
    console.warn(`[admin] delete failed (${code})`);
    return { error: ownerRpcProblem(code), n };
  }
  redirect(`/admin/leads?done=deleted&n=${Number(data) || 0}`);
}
