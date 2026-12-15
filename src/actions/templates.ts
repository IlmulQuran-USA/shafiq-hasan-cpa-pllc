"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { rpcCode } from "@/lib/admin/access";
import { isUuid } from "@/lib/admin/format";
import { staffOrNull } from "@/lib/admin/guard";
import { TIMED_OUT } from "@/lib/admin/http";
import { sameOriginHeaders } from "@/lib/admin/origin";
import { templateProblem, templateText } from "@/lib/admin/templates";

/*
 * Note templates in Settings (docs/admin-v2-plan.md P2): the owner, signed in with the
 * second factor, adds, changes and removes them. No fresh code is asked for. The
 * database checks the same again and logs each change with the template's id only
 * (template_added, template_changed, template_removed). Logs carry codes only.
 */

export type TemplateProblem =
  "template_title" | "template_body" | "templates_full" | "invalid" | "missing" | "refused" | "unavailable";
export type TemplateState = { error?: TemplateProblem; n: number } | null;

const DONE = "/admin/settings?done=";

/** The origin, a signed-in owner at aal2: the person, or the problem. */
async function owner() {
  if (!sameOriginHeaders(await headers())) return "refused" as const;
  let staff;
  try {
    staff = await staffOrNull();
  } catch {
    return "unavailable" as const;
  }
  if (!staff) redirect(TIMED_OUT);
  if (staff.role !== "owner" || staff.aal !== "aal2") return "refused" as const;
  return staff;
}

function problemOf(code: string): TemplateProblem {
  switch (code) {
    case "AD014":
      return "templates_full";
    case "P0002":
      return "missing";
    case "42501":
      return "refused";
    case "22023":
      return "invalid";
    default:
      return "unavailable";
  }
}

function fields(form: FormData) {
  const title = form.get("title");
  const body = form.get("body");
  return { title: typeof title === "string" ? title : "", body: typeof body === "string" ? body : "" };
}

export async function addTemplateAction(prev: TemplateState, form: FormData): Promise<TemplateState> {
  const n = (prev?.n ?? 0) + 1;
  const staff = await owner();
  if (typeof staff === "string") return { error: staff, n };
  const { title, body } = fields(form);
  const problem = templateProblem(title, body);
  if (problem) return { error: problem, n };
  const { error } = await staff.supabase.rpc("settings_add_template", {
    p_title: templateText(title),
    p_body: templateText(body),
  });
  if (error) {
    const c = rpcCode(error);
    console.warn(`[settings] template add failed (${c})`);
    return { error: problemOf(c), n };
  }
  redirect(`${DONE}template_added#adm-templates`);
}

export async function changeTemplateAction(prev: TemplateState, form: FormData): Promise<TemplateState> {
  const n = (prev?.n ?? 0) + 1;
  const staff = await owner();
  if (typeof staff === "string") return { error: staff, n };
  const id = form.get("id");
  if (!isUuid(id)) return { error: "missing", n };
  const { title, body } = fields(form);
  const problem = templateProblem(title, body);
  if (problem) return { error: problem, n };
  const { error } = await staff.supabase.rpc("settings_change_template", {
    p_id: id,
    p_title: templateText(title),
    p_body: templateText(body),
  });
  if (error) {
    const c = rpcCode(error);
    console.warn(`[settings] template change failed (${c})`);
    return { error: problemOf(c), n };
  }
  redirect(`${DONE}template_changed#adm-templates`);
}

export async function removeTemplateAction(prev: TemplateState, form: FormData): Promise<TemplateState> {
  const n = (prev?.n ?? 0) + 1;
  const staff = await owner();
  if (typeof staff === "string") return { error: staff, n };
  const id = form.get("id");
  if (!isUuid(id)) return { error: "missing", n };
  const { error } = await staff.supabase.rpc("settings_remove_template", { p_id: id });
  if (error) {
    const c = rpcCode(error);
    console.warn(`[settings] template remove failed (${c})`);
    return { error: problemOf(c), n };
  }
  redirect(`${DONE}template_removed#adm-templates`);
}
