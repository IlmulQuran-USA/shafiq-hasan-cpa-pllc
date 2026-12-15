"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { array, maxLength, minLength, object, optional, overwrite, refine, string, union, literal } from "zod/mini";
import {
  BULK_MAX,
  CONTACT_NOTE_MAX,
  isContactKind,
  isOutcome,
  isStatus,
  isUuid,
  NOTE_MAX,
  type LeadStatus,
  type Outcome,
} from "@/lib/admin/format";
import { linkBase, memberHost, readNotice, sendAssignEmail } from "@/lib/admin/assign-email";
import { staffOrNull } from "@/lib/admin/guard";
import { rpcCode } from "@/lib/admin/access";
import { TIMED_OUT } from "@/lib/admin/http";
import { dayParam, safeBack } from "@/lib/admin/leads-query";

/*
 * The daily work on leads (docs/admin-v2-plan.md C4): person, status with its outcome,
 * follow-up date, contact log, notes, and several leads at once. Each action checks the
 * guard first, then its fields with Zod (CLAUDE.md §5), then calls one database
 * function. The database checks again (is_staff_mfa) and its triggers write the log.
 * Logs carry the error code only, never a note or a lead's details.
 *
 * Giving leads to another person (after v2, P3) goes through admin_assign_notify and
 * admin_bulk_notify: the same change, plus what one email needs when one is due. The
 * email is sent after the change is saved; if it fails, the page says so in one line
 * (mail=failed) and the change stands. Until the owner has pushed that migration, the
 * database has no such function (PostgREST answers PGRST202): the action then makes the
 * same change with admin_assign or admin_bulk, as before, and sends no email.
 */

export type LeadErrorCode =
  | "invalid"
  | "missing"
  | "unavailable"
  | "outcome"
  | "date"
  | "member"
  | "note_empty"
  | "note_long"
  | "nothing"
  | "too_many";
export type LeadActionState = { error?: LeadErrorCode; n: number } | null;

type Staff = NonNullable<Awaited<ReturnType<typeof staffOrNull>>>;
type Rpc = Staff["supabase"]["rpc"];

/** Windows line breaks count as one character, as in the database's length checks. */
const text = (max: number) =>
  string().check(
    overwrite((v) => v.replace(/\r\n?/g, "\n").trim()),
    maxLength(max),
  );
const id = string().check(refine(isUuid));

/**
 * The guard, then `work`, which returns where to go next or an error. An unknown
 * database error is "unavailable"; a refused value (22023) or a lead gone (P0002) has
 * its own message. Never logs more than the code.
 */
async function run(
  prev: LeadActionState,
  name: string,
  work: (rpc: Rpc, me: string) => Promise<string | LeadErrorCode>,
): Promise<LeadActionState> {
  const n = (prev?.n ?? 0) + 1;
  let staff;
  try {
    staff = await staffOrNull();
  } catch {
    return { error: "unavailable", n };
  }
  if (!staff) redirect(TIMED_OUT);
  let next: string | LeadErrorCode;
  try {
    next = await work(staff.supabase.rpc.bind(staff.supabase) as Rpc, staff.userId);
  } catch (err) {
    const code = err instanceof RpcError ? err.code : "rpc";
    console.warn(`[admin] ${name} failed (${code})`);
    return { error: code === "P0002" ? "missing" : code === "22023" ? "invalid" : "unavailable", n };
  }
  if (!next.startsWith("/")) return { error: next as LeadErrorCode, n };
  redirect(next);
}

class RpcError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
/** The function's answer, or an RpcError with the database's code. */
async function call<T>(promise: PromiseLike<{ data: T | null; error: { code?: unknown } | null }>) {
  const { data, error } = await promise;
  if (error) throw new RpcError(rpcCode(error));
  return data as T;
}

/**
 * The new function (P3), or, while the database does not have it yet (PGRST202: the
 * migration is pushed by the owner after the deploy), the old one: the same change, no
 * email. Any other error is the new function's own.
 */
async function beforeOrAfterPush(now: () => Promise<unknown>, before: () => Promise<unknown>) {
  try {
    return await now();
  } catch (err) {
    if (err instanceof RpcError && err.code === "PGRST202") return before();
    throw err;
  }
}

/** The email for an assignment, when the database says one is due; never throws. */
async function notify(answer: unknown): Promise<"none" | "sent" | "failed"> {
  const notice = readNotice(answer);
  if (!notice) return "none";
  // The link uses the address the member is signed in at, if it is one of the site's own.
  let host: string | null = null;
  try {
    host = memberHost(await headers());
  } catch {
    // No request headers: the site's address from content/site.json.
  }
  try {
    return await sendAssignEmail(notice, linkBase(host));
  } catch {
    console.warn("[admin] assignment email failed (exception)");
    return "failed";
  }
}

const leadUrl = (lead: string, done: string, extra = "") => `/admin/leads/${lead}?done=${done}${extra}`;

/* ── One lead ────────────────────────────────────────────────────────────────── */

const Assign = object({ id, person: union([literal(""), literal("me"), id]) });
/** Person: a member, yourself ("I'll take it"), or nobody. */
export async function assignAction(prev: LeadActionState, form: FormData): Promise<LeadActionState> {
  return run(prev, "assign", async (rpc, me) => {
    const p = Assign.safeParse({ id: form.get("id"), person: form.get("person") ?? "" });
    if (!p.success) return "invalid";
    const person = p.data.person === "me" ? me : p.data.person || null;
    let answer: unknown;
    try {
      answer = await beforeOrAfterPush(
        () => call(rpc("admin_assign_notify", { p_ids: [p.data.id], p_person: person })),
        async () => void (await call(rpc("admin_assign", { p_ids: [p.data.id], p_person: person }))),
      );
    } catch (err) {
      if (err instanceof RpcError && err.code === "22023") return "member";
      throw err;
    }
    const mail = await notify(answer);
    return leadUrl(p.data.id, "assigned", mail === "failed" ? "&mail=failed" : "");
  });
}

const Status = object({
  id,
  status: string().check(refine(isStatus)),
  outcome: optional(string()),
});
/** Status; closing needs an outcome (client, not a fit, no reply). */
export async function statusAction(prev: LeadActionState, form: FormData): Promise<LeadActionState> {
  return run(prev, "status", async (rpc) => {
    const p = Status.safeParse({
      id: form.get("id"),
      status: form.get("status"),
      outcome: (form.get("outcome") as string | null) ?? undefined,
    });
    if (!p.success) return "invalid";
    const status = p.data.status as LeadStatus;
    let outcome: Outcome | undefined;
    if (status === "closed") {
      if (!isOutcome(p.data.outcome)) return "outcome";
      outcome = p.data.outcome;
    }
    await call(rpc("admin_set_status", { p_ids: [p.data.id], p_status: status, p_outcome: outcome }));
    return leadUrl(p.data.id, "status");
  });
}

const FollowUp = object({ id, on: string() });
/** The follow-up date (a day in Central time, from today), or none. */
export async function followUpAction(prev: LeadActionState, form: FormData): Promise<LeadActionState> {
  return run(prev, "follow-up", async (rpc) => {
    const p = FollowUp.safeParse({ id: form.get("id"), on: form.get("on") ?? "" });
    if (!p.success) return "invalid";
    const on = p.data.on === "" ? null : dayParam(p.data.on);
    if (p.data.on !== "" && !on) return "date";
    try {
      const found = await call<boolean>(rpc("admin_set_follow_up", { p_id: p.data.id, p_on: on }));
      if (!found) return "missing";
    } catch (err) {
      if (err instanceof RpcError && err.code === "22023") return "date";
      throw err;
    }
    return leadUrl(p.data.id, "follow_up");
  });
}

const Contact = object({ id, kind: string().check(refine(isContactKind)), note: text(CONTACT_NOTE_MAX) });
/** One click on the contact log, with an optional short note. */
export async function contactAction(prev: LeadActionState, form: FormData): Promise<LeadActionState> {
  return run(prev, "contact", async (rpc) => {
    const p = Contact.safeParse({ id: form.get("id"), kind: form.get("kind"), note: form.get("note") ?? "" });
    if (!p.success) {
      return p.error.issues.some((i) => i.path[0] === "note") ? "note_long" : "invalid";
    }
    const found = await call<boolean>(
      rpc("admin_log_contact", { p_id: p.data.id, p_kind: p.data.kind, p_note: p.data.note || undefined }),
    );
    if (!found) return "missing";
    return leadUrl(p.data.id, "contact", `&kind=${p.data.kind}`);
  });
}

const Note = object({ id, body: text(NOTE_MAX) });
/** A note on the timeline: 1 to 2,000 characters. */
export async function noteAction(prev: LeadActionState, form: FormData): Promise<LeadActionState> {
  return run(prev, "note", async (rpc) => {
    const p = Note.safeParse({ id: form.get("id"), body: form.get("body") ?? "" });
    if (!p.success) return p.error.issues.some((i) => i.path[0] === "body") ? "note_long" : "invalid";
    if (p.data.body === "") return "note_empty";
    const found = await call<boolean>(rpc("admin_add_note", { p_id: p.data.id, p_body: p.data.body }));
    if (!found) return "missing";
    return leadUrl(p.data.id, "note");
  });
}

/* ── Several leads at once ───────────────────────────────────────────────────── */

const Bulk = object({
  ids: array(id).check(minLength(1)),
  status: union([literal(""), string().check(refine(isStatus))]),
  outcome: optional(string()),
  person: union([literal(""), literal("none"), literal("me"), id]),
});
/**
 * Status and/or person of up to 30 leads, in one request: the database changes all of
 * them or none (C4). Back to the same page of the table.
 */
export async function bulkAction(prev: LeadActionState, form: FormData): Promise<LeadActionState> {
  return run(prev, "bulk", async (rpc, me) => {
    const ids = form.getAll("ids");
    if (ids.length > BULK_MAX) return "too_many";
    const p = Bulk.safeParse({
      ids,
      status: form.get("status") ?? "",
      outcome: (form.get("outcome") as string | null) ?? undefined,
      person: form.get("person") ?? "",
    });
    if (!p.success) return "invalid";
    const { status, person } = p.data;
    if (status === "" && person === "") return "nothing";
    let outcome: Outcome | undefined;
    if (status === "closed") {
      if (!isOutcome(p.data.outcome)) return "outcome";
      outcome = p.data.outcome;
    }
    const args = {
      p_ids: p.data.ids,
      p_status: (status || undefined) as LeadStatus | undefined,
      p_outcome: outcome,
      p_person: person === "me" ? me : person && person !== "none" ? person : undefined,
      p_unassign: person === "none",
    };
    const answer: unknown = await beforeOrAfterPush(
      () => call(rpc("admin_bulk_notify", args)),
      async () => ({ n: await call<number>(rpc("admin_bulk", args)), notice: null }),
    );
    const mail = await notify(answer);
    const back = safeBack(form.get("back"));
    const n = Number((answer as { n?: unknown } | null)?.n) || 0;
    return `${back}${back.includes("?") ? "&" : "?"}done=bulk&n=${n}${mail === "failed" ? "&mail=failed" : ""}`;
  });
}
