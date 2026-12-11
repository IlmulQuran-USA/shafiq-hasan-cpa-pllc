"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { rpcCode } from "@/lib/admin/access";
import { isUuid } from "@/lib/admin/format";
import { staffOrNull, type Staff } from "@/lib/admin/guard";
import { TIMED_OUT } from "@/lib/admin/http";
import { sameOriginHeaders } from "@/lib/admin/origin";
import { checkOwnerCode, ownerRpcProblem, readReason, SESSION_ENDED, type OwnerProblem } from "@/lib/admin/owner-step";
import type { TeamDone } from "@/lib/admin/team";
import { banUser, inviteUser, unbanUser, type AuthAdminResult } from "@/lib/team/auth-admin";

/*
 * The Team page's changes, owner only (docs/admin-v2-plan.md C8, C9, D; checklist 6.1 to
 * 6.6). Every change runs in this order (D, "How auth-admin.ts is guarded"):
 *   1. the origin: Next.js's own Server Action check, plus Sec-Fetch-Site and Origin;
 *   2. an owner with a full session (the database's answer, src/lib/admin/access.ts);
 *   3. the fields (Zod);
 *   4. the authenticator code, when the last one is more than 5 minutes old (L2);
 *   5. the database step: it checks the owner and the code's time again and writes the log
 *      row in the same transaction. If it refuses, nothing else happens: the secret key
 *      is never read;
 *   6. then the Supabase Auth call (invite, block or unblock sign-in);
 *   7. then the closing database step (the new member's rows, or the Auth answer logged).
 * A removed person has lost access at step 5 (staff row and sessions gone), so a failed
 * block never leaves access open: the page shows it and offers the retry.
 * Logs carry a short code only, never an email, a name, a reason or the key.
 */

export type TeamActionState = { error?: OwnerProblem; n: number } | null;

const user = z.string().refine(isUuid);
const role = z.enum(["owner", "staff"]);
const FIELDS = {
  invite: z.object({
    email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
    name: z.string().trim().min(1).max(100),
    role,
  }),
  role: z.object({ user, role }),
  remove: z.object({ user }),
  restore: z.object({ user, role }),
  resend: z.object({ user }),
  withdraw: z.object({ user }),
  reset: z.object({ user }),
} as const;
type Op = keyof typeof FIELDS;
const isOp = (v: unknown): v is Op => typeof v === "string" && Object.hasOwn(FIELDS, v);

/** A refused field, in the dialog's words (the field it belongs to gets the focus). */
function fieldProblem(error: z.ZodError): OwnerProblem {
  const path = error.issues[0]?.path[0];
  return path === "email" ? "email" : path === "name" ? "name" : "invalid";
}

class Refused extends Error {
  constructor(public readonly problem: OwnerProblem) {
    super(problem);
  }
}

export async function teamAction(prev: TeamActionState, form: FormData): Promise<TeamActionState> {
  const n = (prev?.n ?? 0) + 1;
  if (!sameOriginHeaders(await headers())) return { error: "refused", n };
  let staff;
  try {
    staff = await staffOrNull();
  } catch {
    return { error: "unavailable", n };
  }
  if (!staff) redirect(TIMED_OUT);
  if (staff.role !== "owner" || staff.aal !== "aal2") return { error: "refused", n };

  const op = form.get("op");
  if (!isOp(op)) return { error: "invalid", n };
  const raw = Object.fromEntries(["email", "name", "role", "user"].map((k) => [k, form.get(k) ?? undefined]));
  const parsed = FIELDS[op].safeParse(raw);
  if (!parsed.success) return { error: fieldProblem(parsed.error), n };
  const reason = op === "remove" ? readReason(form.get("reason")) : null;
  if (op === "remove" && !reason) return { error: "reason", n };

  let problem;
  try {
    problem = await checkOwnerCode(staff.supabase, form.get("code"));
  } catch {
    problem = "unavailable" as const;
  }
  if (problem === SESSION_ENDED) redirect(TIMED_OUT);
  if (problem) return { error: problem, n };

  let done: TeamDone;
  try {
    done = await run(staff, op, parsed.data as Fields, reason ?? "");
  } catch (err) {
    if (err instanceof Refused) return { error: err.problem, n };
    console.warn(`[team] ${op} failed (exception)`);
    return { error: "unavailable", n };
  }
  redirect(`/admin/team?done=${done}`);
}

type Fields = { email?: string; name?: string; role?: "owner" | "staff"; user?: string };

/** The steps of one change, after the checks above. Throws Refused when the database says no. */
async function run(staff: Staff, op: Op, f: Fields, reason: string): Promise<TeamDone> {
  const db = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await staff.supabase.rpc(fn as never, args as never);
    if (error) {
      const code = rpcCode(error);
      console.warn(`[team] ${op}: ${fn} refused (${code})`);
      throw new Refused(ownerRpcProblem(code));
    }
    return data as T;
  };
  /** Steps 6 and 7 for a block or unblock: the Auth call, then its answer in the log. */
  const signIn = async (userId: string, blocked: boolean) => {
    const answer: AuthAdminResult = blocked ? await banUser(userId) : await unbanUser(userId);
    if (!answer.ok) console.warn(`[team] ${blocked ? "block" : "unblock"} failed (${answer.code})`);
    await db("team_log_sign_in", {
      p_user: userId,
      p_blocked: blocked,
      p_ok: answer.ok,
      p_code: answer.ok ? undefined : answer.code,
    });
    return answer.ok;
  };
  /** An invitation sent again to someone who never accepted it (logged first, then sent). */
  const sendAgain = async (userId: string) => {
    const email = await db<string>("team_resend_invite", { p_user: userId });
    const sent = await inviteUser(email);
    if (!sent.ok) console.warn(`[team] invite failed (${sent.code})`);
    return sent.ok;
  };
  /** A former person back, with the same account (R4): the row, the block lifted, the invitation if never accepted. */
  const restore = async (userId: string, r: "owner" | "staff"): Promise<TeamDone> => {
    const back = await db<{ accepted: boolean }>("team_restore", { p_user: userId, p_role: r });
    if (!(await signIn(userId, false))) return "restored_blocked";
    if (back.accepted) return "restored";
    return (await sendAgain(userId)) ? "restored_invited" : "restored_not_sent";
  };

  switch (op) {
    case "invite": {
      const begin = await db<{ mode: "invite" | "restore"; user_id: string | null; accepted?: boolean }>(
        "team_begin_invite",
        { p_email: f.email, p_name: f.name, p_role: f.role },
      );
      if (begin.mode === "restore" && begin.user_id) return restore(begin.user_id, f.role!);
      let account = begin.user_id;
      // An account that accepted an invitation before (never a person of the firm): it
      // keeps its password; no new email and no second account.
      if (!account || !begin.accepted) {
        const sent = await inviteUser(f.email!);
        if (!sent.ok) {
          console.warn(`[team] invite failed (${sent.code})`);
          throw new Refused("invite_failed");
        }
        account = sent.userId ?? account;
      }
      if (!account) throw new Refused("invite_failed");
      await db("team_add_member", { p_user: account, p_email: f.email, p_name: f.name, p_role: f.role });
      return begin.accepted ? "added" : "invited";
    }
    case "role":
      await db("team_set_role", { p_user: f.user, p_role: f.role });
      return "role";
    case "remove":
      // Access ends here, with the log row; the block is the second lock.
      await db("team_remove", { p_user: f.user, p_reason: reason });
      return (await signIn(f.user!, true)) ? "removed" : "removed_not_blocked";
    case "withdraw":
      await db("team_withdraw_invite", { p_user: f.user });
      return (await signIn(f.user!, true)) ? "withdrawn" : "withdrawn_not_blocked";
    case "resend":
      if (!(await sendAgain(f.user!))) throw new Refused("invite_failed");
      return "resent";
    case "restore":
      return restore(f.user!, f.role!);
    case "reset":
      await db("team_reset_mfa", { p_user: f.user });
      return "reset";
  }
}
