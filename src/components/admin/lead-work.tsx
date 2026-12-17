"use client";

import { Check, Copy } from "lucide-react";
import {
  createContext,
  startTransition,
  useActionState,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type FormEvent,
} from "react";
import {
  assignAction,
  contactAction,
  followUpAction,
  noteAction,
  statusAction,
  type LeadActionState,
} from "@/actions/admin-leads";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTACT_KINDS,
  CONTACT_NOTE_MAX,
  fill,
  NOTE_MAX,
  OUTCOMES,
  STATUSES,
  type LeadStatus,
  type Outcome,
} from "@/lib/admin/format";
import type { NoteTemplate } from "@/lib/admin/templates";
import { adminText } from "@/lib/admin/text";

/*
 * The work on one lead (docs/admin-v2-plan.md C4, I): each part is its own small form
 * and Server Action, so one click changes one thing. A pending button shows the spinner;
 * an error is announced and takes the focus; success reloads the page with a notice.
 */

const t = adminText.lead;
const noSubscribe = () => () => {};
const statusText = adminText.statuses as Record<LeadStatus, string>;
const outcomeText = adminText.outcomes as Record<string, string>;
const kindText = t.kinds as Record<string, string>;
type Action = (prev: LeadActionState, form: FormData) => Promise<LeadActionState>;

/**
 * The action's state, the error's words (the error takes the focus when it appears), and
 * what the forms below need to send it. Each form submits through `submit`, not React's
 * own form action: React resets a form after its action, which put a field back to its
 * old value on screen while the choice made with it stayed open (a Status shown as
 * "Contacted" with the outcome of Closed still asked). Before the page's script has
 * loaded, the form's `action` still sends it the plain way.
 */
function useLeadAction(action: Action) {
  const [state, dispatch, pending] = useActionState(action, null);
  const [sent, setSent] = useState<{ form: string; button: string } | null>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (state?.error) alert.current?.focus();
  }, [state]);
  const error = state?.error
    ? fill((t.errors as Record<string, string>)[state.error] ?? t.errors.unavailable, { max: NOTE_MAX })
    : undefined;
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const form = e.currentTarget;
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const button = submitter instanceof HTMLButtonElement ? submitter : null;
    // The pressed button's own name and value go with the fields (the contact kind).
    const data = new FormData(form, button);
    setSent({ form: form.dataset.form ?? "", button: button?.name ? `${button.name}=${button.value}` : "" });
    startTransition(() => dispatch(data));
  };
  return { state, alert, error, dispatch, submit, pending, sent };
}
type Work = ReturnType<typeof useLeadAction>;

/** Which button of which form is waiting: only that one shows the spinner. */
const Busy = createContext<{ pending: boolean; button: string | null }>({ pending: false, button: null });

function LeadForm({ work, children, ...props }: { work: Work } & Omit<ComponentProps<"form">, "action" | "onSubmit">) {
  const key = useId();
  const mine = work.pending && work.sent?.form === key;
  // "" once this form's script is running (the same marker as the sign-in forms).
  const ready = useSyncExternalStore(
    noSubscribe,
    () => "",
    () => undefined,
  );
  return (
    <Busy.Provider value={{ pending: work.pending, button: mine ? (work.sent?.button ?? "") : null }}>
      <form data-form={key} data-ready={ready} action={work.dispatch} onSubmit={work.submit} {...props}>
        {children}
      </form>
    </Busy.Provider>
  );
}

function Alert({ refEl, error }: { refEl: React.RefObject<HTMLParagraphElement | null>; error?: string }) {
  return (
    <p ref={refEl} className="adm-alert" role="alert" tabIndex={-1} hidden={!error}>
      {error}
    </p>
  );
}

function Submit({
  children,
  pendingText,
  variant = "primary",
  className,
  name,
  value,
}: {
  children: React.ReactNode;
  pendingText?: string;
  variant?: "primary" | "outline";
  className?: string;
  name?: string;
  value?: string;
}) {
  const { pending, button } = useContext(Busy);
  // With several submit buttons, only the one that was pressed shows the spinner.
  const mine = button !== null && (!name || button === `${name}=${value}`);
  return (
    <Button
      type="submit"
      variant={variant}
      loading={mine}
      disabled={pending}
      className={className}
      name={name}
      value={value}
    >
      {mine && pendingText ? pendingText : children}
    </Button>
  );
}

/** Person: a member, "I'll take it", or no one. */
export function PersonForm({
  id,
  assignedTo,
  people,
  me,
}: {
  id: string;
  assignedTo: string | null;
  people: { user_id: string; name: string }[];
  me: string;
}) {
  const work = useLeadAction(assignAction);
  const { alert, error } = work;
  return (
    <div className="adm-work-form">
      <Alert refEl={alert} error={error} />
      {/* "I'll take it" first: the usual case is one click. Its own form, so the list's value is not sent with it. */}
      {assignedTo !== me && (
        <LeadForm work={work} className="adm-work-actions">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="person" value="me" />
          <Submit pendingText={t.saving}>{t.take}</Submit>
        </LeadForm>
      )}
      <LeadForm work={work} className="adm-work-form" noValidate>
        <input type="hidden" name="id" value={id} />
        <Field id="adm-person" label={t.person}>
          {(p) => (
            <NativeSelect {...p} name="person" defaultValue={assignedTo ?? ""}>
              <option value="">{t.nobody}</option>
              {people.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <div className="adm-work-actions">
          <Submit variant="outline" pendingText={t.saving}>
            {t.save_person}
          </Submit>
        </div>
      </LeadForm>
    </div>
  );
}

/** Status; choosing Closed asks how the lead ended. */
export function StatusForm({ id, status, outcome }: { id: string; status: LeadStatus; outcome: Outcome | null }) {
  const work = useLeadAction(statusAction);
  const { state, alert, error } = work;
  const [chosen, setChosen] = useState<LeadStatus>(status);
  const outcomeError = state?.error === "outcome" ? error : undefined;
  return (
    <LeadForm work={work} className="adm-work-form" noValidate>
      <Alert refEl={alert} error={outcomeError ? undefined : error} />
      <input type="hidden" name="id" value={id} />
      <Field id="adm-status" label={t.status_label}>
        {(p) => (
          <NativeSelect {...p} name="status" value={chosen} onChange={(e) => setChosen(e.target.value as LeadStatus)}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusText[s]}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      {chosen === "closed" && (
        <fieldset
          className="adm-choices"
          aria-describedby={outcomeError ? "adm-outcome-error" : undefined}
          aria-invalid={outcomeError ? true : undefined}
        >
          <legend>{t.outcome}</legend>
          {OUTCOMES.map((o) => (
            <label key={o} className="adm-choice">
              <input type="radio" name="outcome" value={o} defaultChecked={outcome === o} />
              <span>{outcomeText[o]}</span>
            </label>
          ))}
          {outcomeError && (
            <p id="adm-outcome-error" className="field-error">
              {outcomeError}
            </p>
          )}
        </fieldset>
      )}
      <div className="adm-work-actions">
        <Submit variant="outline" pendingText={t.saving}>
          {t.save_status}
        </Submit>
      </div>
    </LeadForm>
  );
}

/** The follow-up date, from today (Central time) to two years ahead, or none. */
export function FollowUpForm({ id, on, today, max }: { id: string; on: string | null; today: string; max: string }) {
  const work = useLeadAction(followUpAction);
  const { state, alert, error } = work;
  const dateError = state?.error === "date" ? error : undefined;
  return (
    <div className="adm-work-form">
      <LeadForm work={work} noValidate className="adm-work-form">
        <Alert refEl={alert} error={dateError ? undefined : error} />
        <input type="hidden" name="id" value={id} />
        <Field id="adm-follow-up" label={t.follow_up} hint={t.follow_up_hint} error={dateError}>
          {(p) => <Input {...p} type="date" name="on" defaultValue={on ?? ""} min={today} max={max} />}
        </Field>
        <div className="adm-work-actions">
          <Submit variant="outline" pendingText={t.saving}>
            {t.save_follow_up}
          </Submit>
        </div>
      </LeadForm>
      {on && (
        <LeadForm work={work} className="adm-work-actions">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="on" value="" />
          <Submit variant="outline" pendingText={t.saving}>
            {t.clear_follow_up}
          </Submit>
        </LeadForm>
      )}
    </div>
  );
}

/** L6: after a missed call, the next business day in one click. */
export function NextDayForm({ id, day, label }: { id: string; day: string; label: string }) {
  const work = useLeadAction(followUpAction);
  const { alert, error } = work;
  return (
    <LeadForm work={work} className="adm-next-day">
      <Alert refEl={alert} error={error} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="on" value={day} />
      <Submit variant="outline" pendingText={t.saving}>
        {label}
      </Submit>
    </LeadForm>
  );
}

/**
 * "Start from a template" (P2): a list of the owner's templates and a Use button, which
 * puts the chosen text into the box and moves the focus there. The box stays editable;
 * what is saved is an ordinary note, with no link back to the template. Nothing here is
 * sent with the form (the list has no name). Shown only when there are templates.
 */
function TemplatePicker({
  idPrefix,
  templates,
  onUse,
}: {
  idPrefix: string;
  templates: NoteTemplate[];
  onUse: (body: string) => void;
}) {
  const [chosen, setChosen] = useState("");
  if (templates.length === 0) return null;
  const use = () => {
    const tpl = templates.find((x) => x.id === chosen);
    if (tpl) onUse(tpl.body);
  };
  return (
    <div className="adm-template-pick">
      <Field id={`${idPrefix}-template`} label={t.template.label} hint={t.template.hint}>
        {(p) => (
          <NativeSelect {...p} value={chosen} onChange={(e) => setChosen(e.target.value)}>
            <option value="">{t.template.none}</option>
            {templates.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <Button type="button" variant="outline" onClick={use} disabled={!chosen}>
        {t.template.use}
      </Button>
    </div>
  );
}

/** The contact log: four one-click buttons, with an optional short note. */
export function ContactForm({ id, templates = [] }: { id: string; templates?: NoteTemplate[] }) {
  const work = useLeadAction(contactAction);
  const { state, alert, error } = work;
  const [note, setNote] = useState("");
  const box = useRef<HTMLInputElement>(null);
  const length = note.replace(/\r\n?/g, "\n").trim().length;
  const over = length > CONTACT_NOTE_MAX;
  const noteError =
    state?.error === "note_long" || over ? fill(t.errors.note_long, { max: CONTACT_NOTE_MAX }) : undefined;
  return (
    <LeadForm work={work} className="adm-work-form" noValidate>
      <Alert refEl={alert} error={state?.error === "note_long" ? undefined : error} />
      <input type="hidden" name="id" value={id} />
      <TemplatePicker
        idPrefix="adm-contact"
        templates={templates}
        onUse={(body) => {
          // The contact note is one line: the template's line breaks become spaces.
          setNote(body.replace(/\s*\n\s*/g, " "));
          box.current?.focus();
        }}
      />
      <Field id="adm-contact-note" label={t.contact_note} hint={t.contact_hint} error={noteError}>
        {(p) => (
          <Input
            {...p}
            ref={box}
            name="note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            autoComplete="off"
            placeholder={t.contact_placeholder}
          />
        )}
      </Field>
      <p className={over ? "adm-counter adm-counter-over" : "adm-counter"} aria-live="polite">
        {fill(t.contact_count, { n: length, max: CONTACT_NOTE_MAX })}
      </p>
      <div className="adm-contact-buttons">
        {CONTACT_KINDS.map((k) => (
          <Submit key={k} variant="outline" name="kind" value={k}>
            {kindText[k]}
          </Submit>
        ))}
      </div>
    </LeadForm>
  );
}

/** A note on the timeline (add only: a correction is a new note). */
export function NoteForm({ id, templates = [] }: { id: string; templates?: NoteTemplate[] }) {
  const work = useLeadAction(noteAction);
  const { state, alert, error } = work;
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const length = text.replace(/\r\n?/g, "\n").trim().length;
  const over = length > NOTE_MAX;
  const fieldError =
    state?.error === "note_empty" || state?.error === "note_long" || over
      ? over || state?.error === "note_long"
        ? fill(t.errors.note_long, { max: NOTE_MAX })
        : t.errors.note_empty
      : undefined;
  return (
    <LeadForm work={work} className="adm-work-form" noValidate>
      <Alert refEl={alert} error={fieldError ? undefined : error} />
      <input type="hidden" name="id" value={id} />
      <TemplatePicker
        idPrefix="adm-note"
        templates={templates}
        onUse={(body) => {
          setText(body);
          box.current?.focus();
        }}
      />
      <Field id="adm-note" label={t.note_label} hint={t.note_hint} error={fieldError}>
        {(p) => (
          <Textarea
            {...p}
            ref={box}
            name="body"
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="adm-note-input"
            placeholder={t.note_placeholder}
          />
        )}
      </Field>
      <p className={over ? "adm-counter adm-counter-over" : "adm-counter"} aria-live="polite">
        {fill(t.note_count, { n: length, max: NOTE_MAX })}
      </p>
      <div className="adm-work-actions">
        <Submit pendingText={t.adding}>{t.note_save}</Submit>
      </div>
    </LeadForm>
  );
}

/** Copies the phone number, and says so. */
export function CopyNumber({ number }: { number: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), 4000);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <span className="adm-copy-number">
      <Button
        variant="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(number);
            setState("copied");
          } catch {
            setState("failed");
          }
        }}
      >
        {state === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {t.copy_number}
      </Button>
      <span role="status" className="adm-copy-status">
        {state === "copied" ? t.copied : state === "failed" ? t.copy_failed : ""}
      </span>
    </span>
  );
}
