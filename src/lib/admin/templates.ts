/*
 * Note templates (docs/admin-v2-plan.md P2): short texts the owner keeps in Settings,
 * which any member can put into the note box or the contact note on a lead's page. The
 * database is the judge (supabase/migrations/20261213233606_after_v2_note_templates.sql);
 * these limits and the count are the same, so the screen can say so before sending.
 */

import { isUuid } from "@/lib/admin/format";

export const TEMPLATE_TITLE_MAX = 60;
export const TEMPLATE_BODY_MAX = 500;
export const TEMPLATES_MAX = 20;

export type NoteTemplate = { id: string; title: string; body: string };

/** A text as the database keeps it: line endings as \n, nothing blank at either end. */
export const templateText = (v: string) => v.replace(/\r\n?/g, "\n").trim();

const isTemplate = (v: unknown): v is NoteTemplate => {
  if (!v || typeof v !== "object") return false;
  const t = v as Record<string, unknown>;
  return (
    isUuid(t.id) &&
    typeof t.title === "string" &&
    t.title.length > 0 &&
    t.title.length <= TEMPLATE_TITLE_MAX &&
    typeof t.body === "string" &&
    t.body.length > 0 &&
    t.body.length <= TEMPLATE_BODY_MAX
  );
};

/** The list from settings_note_templates, or null when the answer is not one. */
export function readTemplates(data: unknown): NoteTemplate[] | null {
  if (!Array.isArray(data) || data.length > TEMPLATES_MAX || !data.every(isTemplate)) return null;
  return data.map(({ id, title, body }) => ({ id, title, body }));
}

/** Checks a title and text as the database does: null when they pass, or which one is wrong. */
export function templateProblem(title: string, body: string): "template_title" | "template_body" | null {
  const t = templateText(title);
  if (t.length === 0 || t.length > TEMPLATE_TITLE_MAX || /[\u0000-\u001f\u007f]/.test(t)) return "template_title";
  const b = templateText(body);
  if (b.length === 0 || b.length > TEMPLATE_BODY_MAX) return "template_body";
  return null;
}
