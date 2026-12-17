"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import {
  addTemplateAction,
  changeTemplateAction,
  removeTemplateAction,
  type TemplateProblem,
  type TemplateState,
} from "@/actions/templates";
import { useReady } from "@/components/admin/owner-dialogs";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fill } from "@/lib/admin/format";
import {
  TEMPLATE_BODY_MAX,
  TEMPLATE_TITLE_MAX,
  TEMPLATES_MAX,
  templateText,
  type NoteTemplate,
} from "@/lib/admin/templates";
import { adminText } from "@/lib/admin/text";

/*
 * The note templates' forms in Settings (docs/admin-v2-plan.md P2), for owners: add one;
 * and for each, change its title and text, or remove it. Each sends to its Server Action
 * (src/actions/templates.ts), which checks everything again; success reloads the page
 * with its message. An error is announced and the focus moves to the field it concerns.
 */

const t = adminText.settings.templates;
const errorText = t.errors as Record<TemplateProblem, string>;
type Action = (prev: TemplateState, form: FormData) => Promise<TemplateState>;
const MAX = { template_title: TEMPLATE_TITLE_MAX, template_body: TEMPLATE_BODY_MAX, templates_full: TEMPLATES_MAX };

function useTemplateForm(action: Action) {
  const [state, dispatch, pending] = useActionState(action, null);
  const [shown, setShown] = useState<number | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const error = state && state.n === shown ? state.error : undefined;
  useEffect(() => {
    if (!error || !form.current) return;
    const target =
      form.current.querySelector<HTMLElement>("[aria-invalid=true]") ??
      form.current.querySelector<HTMLElement>("[data-alert]");
    target?.focus();
  }, [error, state]);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    setShown((state?.n ?? 0) + 1);
    startTransition(() => dispatch(data));
  }
  const words = (e: TemplateProblem) =>
    fill(errorText[e] ?? errorText.unavailable, { max: MAX[e as keyof typeof MAX] ?? "" });
  return { form, submit, pending, error, words };
}

function Alert({ message }: { message?: string }) {
  return (
    <p className="adm-alert" role="alert" tabIndex={-1} data-alert hidden={!message}>
      {message}
    </p>
  );
}

function Counter({ n, max }: { n: number; max: number }) {
  return (
    <p className={n > max ? "adm-counter adm-counter-over" : "adm-counter"} aria-live="polite">
      {fill(t.count_chars, { n, max })}
    </p>
  );
}

/** The title and the text, with their counts (as the database counts them). */
function TemplateFields({
  idPrefix,
  initial,
  titleError,
  bodyError,
}: {
  idPrefix: string;
  initial?: NoteTemplate;
  titleError?: string;
  bodyError?: string;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const titleN = templateText(title).length;
  const bodyN = templateText(body).length;
  return (
    <>
      <Field id={`${idPrefix}-title`} label={t.title_label} hint={t.title_hint} required error={titleError}>
        {(p) => (
          <Input {...p} name="title" value={title} onChange={(e) => setTitle(e.target.value)} autoComplete="off" placeholder={t.title_placeholder} />
        )}
      </Field>
      <Counter n={titleN} max={TEMPLATE_TITLE_MAX} />
      <Field id={`${idPrefix}-body`} label={t.body_label} hint={t.body_hint} required error={bodyError}>
        {(p) => (
          <Textarea
            {...p}
            name="body"
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="adm-note-input"
            placeholder={t.body_placeholder}
          />
        )}
      </Field>
      <Counter n={bodyN} max={TEMPLATE_BODY_MAX} />
    </>
  );
}

const fieldErrors = (error: TemplateProblem | undefined, words: (e: TemplateProblem) => string) => ({
  titleError: error === "template_title" ? words(error) : undefined,
  bodyError: error === "template_body" ? words(error) : undefined,
  alert: error && error !== "template_title" && error !== "template_body" ? words(error) : undefined,
});

/** A new template: a title and a text. */
export function AddTemplateForm() {
  const { form, submit, pending, error, words } = useTemplateForm(addTemplateAction);
  const ready = useReady();
  const { titleError, bodyError, alert } = fieldErrors(error, words);
  return (
    <form ref={form} onSubmit={submit} className="adm-form adm-settings-form" noValidate data-ready={ready}>
      <Alert message={alert} />
      <TemplateFields idPrefix="adm-tpl-new" titleError={titleError} bodyError={bodyError} />
      <div>
        <Button type="submit" loading={pending} disabled={ready === undefined}>
          {pending ? t.adding : t.add}
        </Button>
      </div>
    </form>
  );
}

/** One template: its title and text changed, or the template removed. */
export function ChangeTemplateForms({ template }: { template: NoteTemplate }) {
  return (
    <div className="adm-template-forms">
      <ChangeTemplateForm template={template} />
      <RemoveTemplateForm id={template.id} />
    </div>
  );
}

function ChangeTemplateForm({ template }: { template: NoteTemplate }) {
  const { form, submit, pending, error, words } = useTemplateForm(changeTemplateAction);
  const ready = useReady();
  const { titleError, bodyError, alert } = fieldErrors(error, words);
  return (
    <form ref={form} onSubmit={submit} className="adm-form adm-settings-form" noValidate data-ready={ready}>
      <Alert message={alert} />
      <input type="hidden" name="id" value={template.id} />
      <TemplateFields
        idPrefix={`adm-tpl-${template.id}`}
        initial={template}
        titleError={titleError}
        bodyError={bodyError}
      />
      <div>
        <Button type="submit" loading={pending} disabled={ready === undefined}>
          {pending ? t.saving : t.save}
        </Button>
      </div>
    </form>
  );
}

function RemoveTemplateForm({ id }: { id: string }) {
  const { form, submit, pending, error, words } = useTemplateForm(removeTemplateAction);
  const ready = useReady();
  return (
    <form ref={form} onSubmit={submit} className="adm-template-remove" noValidate data-ready={ready}>
      <Alert message={error ? words(error) : undefined} />
      <input type="hidden" name="id" value={id} />
      <p className="adm-settings-note">{t.remove_hint}</p>
      <div>
        <Button type="submit" variant="outline" loading={pending} disabled={ready === undefined}>
          {pending ? t.removing : t.remove}
        </Button>
      </div>
    </form>
  );
}
