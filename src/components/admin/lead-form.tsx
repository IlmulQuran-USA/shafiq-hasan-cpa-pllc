"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { updateLeadAction } from "@/actions/admin-leads";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { fill, NOTE_MAX, STATUSES, type LeadStatus } from "@/lib/admin/format";
import { adminText } from "@/lib/admin/text";

const t = adminText.lead;
const statusText = adminText.statuses as Record<LeadStatus, string>;

function Save() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" loading={pending} className="adm-submit">
      {pending ? t.saving : t.save}
    </Button>
  );
}

/** Status and staff note of one lead. Saved through updateLeadAction. */
export function LeadForm({ id, status, note, saved }: { id: string; status: LeadStatus; note: string; saved: boolean }) {
  const [state, action] = useActionState(updateLeadAction, null);
  const [text, setText] = useState(note);
  const form = useRef<HTMLFormElement>(null);
  const error = state?.error ? fill(t.errors[state.error], { max: NOTE_MAX }) : undefined;

  useEffect(() => {
    if (!state?.error || !form.current) return;
    const name = state.error === "note_long" ? "staff_note" : state.error === "status" ? "status" : null;
    (name ? form.current.querySelector<HTMLElement>(`[name="${name}"]`) : form.current.querySelector<HTMLElement>("[data-alert]"))?.focus();
  }, [state]);

  const over = text.trim().length > NOTE_MAX;
  return (
    <form ref={form} action={action} className="adm-form adm-form-tight" noValidate>
      {saved && !state && (
        <p className="adm-success" role="status">
          {t.saved}
        </p>
      )}
      <p className="adm-alert" role="alert" tabIndex={-1} data-alert hidden={!error || state?.error === "note_long" || state?.error === "status"}>
        {error}
      </p>
      <input type="hidden" name="id" value={id} />
      <Field id="adm-status" label={t.status} error={state?.error === "status" ? error : undefined}>
        {(p) => (
          <NativeSelect {...p} name="status" defaultValue={status}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusText[s]}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <Field id="adm-note" label={t.note} hint={t.note_hint} error={state?.error === "note_long" || over ? fill(t.errors.note_long, { max: NOTE_MAX }) : undefined}>
        {(p) => (
          <Textarea {...p} name="staff_note" rows={5} value={text} onChange={(e) => setText(e.target.value)} className="adm-note-input" />
        )}
      </Field>
      <p className={over ? "adm-counter adm-counter-over" : "adm-counter"} aria-live="polite">
        {fill(t.note_count, { n: text.trim().length, max: NOTE_MAX })}
      </p>
      <Save />
    </form>
  );
}
