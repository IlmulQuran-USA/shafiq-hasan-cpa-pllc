"use client";

import { Download, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { deleteAction } from "@/actions/admin-owner";
import { CodeField } from "@/components/admin/code-field";
import { CloseIcon } from "@/components/admin/icons";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { codeNeeded, fill } from "@/lib/admin/format";
import { TIMED_OUT } from "@/lib/admin/http";
import { adminText } from "@/lib/admin/text";
import type { OwnerProblem } from "@/lib/admin/owner-step";

/*
 * The owner's dangerous actions (docs/admin-v2-plan.md C6, C7, L2, L4, L10): delete,
 * export the leads, download the Audit log. Each opens a native <dialog> (focus stays
 * inside, Escape closes it, focus returns to the button), full screen on a phone. The
 * code field shows only when the last code is more than 5 minutes old, or when the
 * database says so. Every check is made again on the server.
 */

const t = adminText.owner;
const errorText = t.errors as Record<OwnerProblem, string>;
const REASON_MAX = 300;
const noSubscribe = () => () => {};
/** "" once React has taken over in the browser (e2e waits for data-ready), undefined before. */
export const useReady = () =>
  useSyncExternalStore(
    noSubscribe,
    () => "",
    () => undefined,
  );

/** A code checked in this tab after the page was drawn (the page's own time is older). */
let checkedHere: number | null = null;
/** Whether a dialog asks for a code when it opens: the last one is more than 4 minutes old. */
export const askForCode = (codeAt: number | null) => codeNeeded(Math.max(codeAt ?? 0, checkedHere ?? 0) || null);
/** A code was typed and sent from this tab: the next dialog within 5 minutes need not ask. */
export const codeTypedNow = () => {
  checkedHere = Date.now() / 1000;
};
export const CODE_PROBLEMS: readonly OwnerProblem[] = ["code_format", "code_wrong", "code_needed", "rate_limited"];

/**
 * The dialog itself: a heading, a close button, the content. It does not close while
 * busy. It is drawn at the end of the admin (a portal), so a button inside another form,
 * as the bar of ticked leads, can open it; its events stop at its edge for the same
 * reason (React passes them up its own tree, through the portal).
 */
export function Dialog({
  dialogRef,
  title,
  busy,
  onClosed,
  children,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  title: string;
  busy: boolean;
  onClosed?: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const ready = useReady();
  if (ready === undefined) return null;
  return createPortal(
    <dialog
      ref={dialogRef}
      className="adm-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClose={onClosed}
      onSubmit={(e) => e.stopPropagation()}
      onChange={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="adm-dialog-inner">
        <div className="adm-dialog-head">
          <h2 id={titleId} className="adm-dialog-title">
            {title}
          </h2>
          <button type="button" className="adm-menu-button" disabled={busy} onClick={() => dialogRef.current?.close()}>
            <CloseIcon />
            <span className="adm-sr">{t.close}</span>
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    // Inside the admin's root, whose styles (the code field's among them) it needs.
    document.querySelector(".adm") ?? document.body,
  );
}

/** Why: 10 to 300 characters, with a count; never names or contact details (the hint says so). */
export function ReasonField({
  id,
  label,
  hint,
  placeholder,
  error,
}: {
  id: string;
  label: string;
  hint: string;
  placeholder: string;
  error?: string;
}) {
  const [length, setLength] = useState(0);
  return (
    <Field id={id} label={label} hint={hint} required error={error}>
      {(p) => (
        <>
          <Textarea
            {...p}
            name="reason"
            rows={3}
            maxLength={REASON_MAX}
            placeholder={placeholder}
            className="adm-reason"
            onChange={(e) => setLength(e.target.value.trim().length)}
          />
          <p className="adm-counter" aria-hidden="true">
            {fill(t.reason_counter, { n: length })}
          </p>
        </>
      )}
    </Field>
  );
}

/** Where a refusal is shown: next to its field, or in the alert at the top. */
function placeOf(error: OwnerProblem | undefined) {
  if (!error) return null;
  if (error === "reason" || error === "confirm") return error;
  if (CODE_PROBLEMS.includes(error)) return "code";
  return "alert";
}

/* ── Delete ─────────────────────────────────────────────────────────────────── */

export type PickedLead = { id: string; received: string };

/**
 * "Delete": from one lead's page (`leads`) or from the bar of ticked leads (`pick`, read
 * when the dialog opens). The button stays off until DELETE is typed. On success the
 * action sends the owner to the Leads list, which says how many were deleted.
 */
export function DeleteDialog({
  leads,
  pick,
  codeAt,
  label,
  hint,
  onDone,
}: {
  leads?: PickedLead[];
  pick?: () => PickedLead[];
  codeAt: number | null;
  label: string;
  hint?: string;
  /** After a delete, once the list has been drawn again (the bar recounts its ticks). */
  onDone?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const [state, dispatch, pending] = useActionState(deleteAction, null);
  const [chosen, setChosen] = useState<PickedLead[]>(leads ?? []);
  const [ask, setAsk] = useState(false);
  const [word, setWord] = useState("");
  // Each opening starts clean (its own key): no reason, word or error from before.
  const [round, setRound] = useState(0);
  const [shown, setShown] = useState<number | null>(null);
  const ready = useReady();
  const hintId = useId();

  const error = state && state.n === shown ? state.error : undefined;
  // Success is a redirect: the action ends without a new answer. The page under the
  // dialog is then the new list (from the bar, this component stays), so close it.
  const wasPending = useRef(false);
  useEffect(() => {
    if (pending) {
      wasPending.current = true;
      return;
    }
    if (!wasPending.current) return;
    wasPending.current = false;
    if ((state?.n ?? 0) < (shown ?? 0)) {
      dialog.current?.close();
      onDone?.();
    }
  }, [pending, state, shown, onDone]);
  const place = placeOf(error);
  useEffect(() => {
    if (!error) return;
    if (place === "alert") alertRef.current?.focus();
    else formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [error, place, state]);

  function open() {
    setChosen(pick ? pick() : (leads ?? []));
    setAsk(askForCode(codeAt));
    setWord("");
    setShown(null);
    setRound((r) => r + 1);
    dialog.current?.showModal();
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    if (String(data.get("code") ?? "").trim()) codeTypedNow();
    // Once shown, the code field stays (another mistake must not hide it).
    if (data.has("code")) setAsk(true);
    setShown((state?.n ?? 0) + 1);
    startTransition(() => dispatch(data));
  }

  const n = chosen.length;
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="adm-danger-outline"
        onClick={open}
        aria-haspopup="dialog"
        aria-describedby={hint ? hintId : undefined}
        data-ready={ready}
      >
        <Trash2 aria-hidden="true" />
        {label}
      </Button>
      {hint && (
        <p id={hintId} className="adm-export-hint">
          {hint}
        </p>
      )}
      <Dialog dialogRef={dialog} title={n === 1 ? t.delete.title_one : fill(t.delete.title_many, { n })} busy={pending}>
        <form key={round} ref={formRef} className="adm-form adm-dialog-form" onSubmit={submit} noValidate>
          <p ref={alertRef} className="adm-alert" role="alert" tabIndex={-1} hidden={place !== "alert"}>
            {place === "alert" && error ? (errorText[error] ?? errorText.unavailable) : ""}
          </p>
          <p>{t.delete.intro}</p>
          <div className="adm-picked">
            <p className="adm-picked-label">{t.delete.received_label}</p>
            <ul>
              {chosen.map((l) => (
                <li key={l.id}>
                  <input type="hidden" name="ids" value={l.id} />
                  {l.received}
                </li>
              ))}
            </ul>
          </div>
          <ReasonField
            id={`adm-del-reason-${round}`}
            label={t.delete.reason_label}
            hint={t.delete.reason_hint}
            placeholder={t.delete.reason_placeholder}
            error={place === "reason" ? errorText.reason : undefined}
          />
          <Field
            id={`adm-del-confirm-${round}`}
            label={t.delete.confirm_label}
            required
            error={place === "confirm" ? errorText.confirm : undefined}
          >
            {(p) => (
              <Input
                {...p}
                name="confirm"
                autoComplete="off"
                autoCapitalize="characters"
                placeholder={t.delete.confirm_placeholder}
                spellCheck={false}
                value={word}
                onChange={(e) => setWord(e.target.value)}
              />
            )}
          </Field>
          {(ask || place === "code") && (
            <div className="adm-dialog-code">
              <p>{t.code_intro}</p>
              <CodeField
                id={`adm-del-code-${round}`}
                error={place === "code" && error ? errorText[error] : undefined}
              />
            </div>
          )}
          <div className="adm-dialog-actions">
            <Button
              type="submit"
              className="adm-danger"
              loading={pending}
              disabled={word.trim().toUpperCase() !== t.confirm_word || n === 0}
            >
              {pending ? t.delete.sending : t.delete.submit}
            </Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => dialog.current?.close()}>
              {t.cancel}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

/* ── Downloads ──────────────────────────────────────────────────────────────── */

type DownloadKind = "leads" | "audit";
const DOWNLOADS = {
  leads: { url: "/admin/leads/export", text: t.export, button: adminText.export.button, hint: adminText.export.hint },
  audit: {
    url: "/admin/audit/export",
    text: t.audit_export,
    button: t.audit_export.button,
    hint: t.audit_export.hint,
  },
} as const;

/** Saves the answer's file under the name it gives. */
async function save(res: Response, fallback: string) {
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? fallback;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * "Download CSV" on the Leads page (the leads the list shows) and on the Audit log (its
 * entries for its filters): a dialog that sends the filters, a reason for the leads, and a code when
 * one is needed, then saves the file. `fields` are the page's view, search and filters.
 */
export function DownloadDialog({
  kind,
  fields,
  codeAt,
  disabled,
  count,
}: {
  kind: DownloadKind;
  fields: Record<string, string | null>;
  codeAt: number | null;
  disabled: boolean;
  /** The leads that will be in the file (the list's count). */
  count?: number;
}) {
  const d = DOWNLOADS[kind];
  const dialog = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<OwnerProblem | undefined>();
  const [ask, setAsk] = useState(false);
  const [round, setRound] = useState(0);
  const [note, setNote] = useState("");
  const ready = useReady();
  const hintId = useId();
  const place = placeOf(error);

  useEffect(() => {
    if (place === "alert") alertRef.current?.focus();
    else if (place) formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [place, error, round]);

  function open() {
    setError(undefined);
    setAsk(askForCode(codeAt));
    setRound((r) => r + 1);
    dialog.current?.showModal();
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const body = new FormData(e.currentTarget);
    const typed = String(body.get("code") ?? "").trim() !== "";
    setBusy(true);
    setError(undefined);
    setNote("");
    try {
      const res = await fetch(d.url, { method: "POST", body, credentials: "same-origin" });
      if (res.status === 401) {
        router.push(TIMED_OUT);
        return;
      }
      if (!res.ok) {
        const answer = (await res.json().catch(() => null)) as { error?: OwnerProblem } | null;
        const problem = answer?.error && answer.error in errorText ? answer.error : "unavailable";
        if (CODE_PROBLEMS.includes(problem)) setAsk(true);
        setError(problem);
        return;
      }
      if (typed) codeTypedNow();
      await save(res, `${kind === "audit" ? t.audit_export.file : adminText.export.file}.csv`);
      const rows = Number(res.headers.get("x-audit-rows"));
      const total = Number(res.headers.get("x-audit-total"));
      setNote(
        kind === "audit" && total > rows
          ? fill(t.audit_export.capped, { rows: rows.toLocaleString("en-US"), total: total.toLocaleString("en-US") })
          : d.text.done,
      );
      dialog.current?.close();
    } catch {
      setError("unavailable");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="adm-export">
      <Button
        type="button"
        variant="outline"
        onClick={open}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-describedby={hintId}
        data-ready={ready}
      >
        <Download aria-hidden="true" />
        {d.button}
      </Button>
      <p id={hintId} className="adm-export-hint">
        {d.hint}
      </p>
      <p className="adm-export-hint adm-export-note" role="status">
        {note}
      </p>
      <Dialog dialogRef={dialog} title={d.text.title} busy={busy}>
        <form key={round} ref={formRef} className="adm-form adm-dialog-form" onSubmit={submit} noValidate>
          <p ref={alertRef} className="adm-alert" role="alert" tabIndex={-1} hidden={place !== "alert"}>
            {place === "alert" && error ? (errorText[error] ?? errorText.unavailable) : ""}
          </p>
          <p>{d.text.intro}</p>
          {kind === "leads" && count !== undefined && (
            <p className="adm-picked-label">
              {count === 1 ? t.export.count_one : fill(t.export.count_many, { n: count.toLocaleString("en-US") })}
            </p>
          )}
          {Object.entries(fields).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
          {kind === "leads" && (
            <ReasonField
              id={`adm-exp-reason-${round}`}
              label={t.export.reason_label}
              hint={t.export.reason_hint}
              placeholder={t.export.reason_placeholder}
              error={place === "reason" ? errorText.reason : undefined}
            />
          )}
          {ask && (
            <div className="adm-dialog-code">
              <p>{t.code_intro}</p>
              <CodeField
                id={`adm-exp-code-${round}`}
                error={place === "code" && error ? errorText[error] : undefined}
              />
            </div>
          )}
          <div className="adm-dialog-actions">
            <Button type="submit" loading={busy}>
              {busy ? d.text.sending : d.text.submit}
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => dialog.current?.close()}>
              {t.cancel}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
