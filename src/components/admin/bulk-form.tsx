"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { bulkAction } from "@/actions/admin-leads";
import { DeleteDialog } from "@/components/admin/owner-dialogs";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { BULK_MAX, fill, OUTCOMES, STATUSES, type LeadStatus } from "@/lib/admin/format";
import type { Member } from "@/lib/admin/leads-data";
import { adminText } from "@/lib/admin/text";

/*
 * The Leads table inside one form, with the bar that changes the selected leads at once
 * (docs/admin-v2-plan.md C4, I). The table itself is rendered on the server and passed
 * in; this part only counts the ticked boxes, keeps "select all" in step, and sends
 * the ids, the new status (with its outcome) and/or the new person in one request.
 */

const t = adminText.leads.bulk;
const noSubscribe = () => () => {};
const statusText = adminText.statuses as Record<LeadStatus, string>;
const outcomeText = adminText.outcomes as Record<string, string>;
const errorText = t.errors as Record<string, string>;

export function BulkForm({
  people,
  back,
  owner = false,
  codeAt = null,
  children,
}: {
  people: Member[];
  back: string;
  /** Owners also get "Delete" for the ticked leads (C6). */
  owner?: boolean;
  codeAt?: number | null;
  children: ReactNode;
}) {
  const [state, run, pending] = useActionState(bulkAction, null);
  // "" once this form's script is running (the same marker as the sign-in forms).
  const ready = useSyncExternalStore(
    noSubscribe,
    () => "",
    () => undefined,
  );
  const form = useRef<HTMLFormElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const [count, setCount] = useState(0);
  const [status, setStatus] = useState("");

  const boxes = () => [...(form.current?.querySelectorAll<HTMLInputElement>('input[name="ids"]') ?? [])];
  const sync = () => {
    const all = boxes();
    const ticked = all.filter((b) => b.checked).length;
    setCount(ticked);
    // The table's head has one, and the phone layout its own (the head is hidden there).
    for (const head of form.current?.querySelectorAll<HTMLInputElement>("input[data-select-all]") ?? []) {
      head.checked = ticked > 0 && ticked === all.length;
      head.indeterminate = ticked > 0 && ticked < all.length;
    }
  };
  useEffect(() => {
    if (state?.error) alert.current?.focus();
  }, [state]);

  // The ticked leads with their received dates, for the delete dialog (read when it opens).
  const picked = () =>
    boxes()
      .filter((b) => b.checked)
      .map((b) => ({ id: b.value, received: b.dataset.received ?? "" }));

  return (
    <form
      data-ready={ready}
      ref={form}
      action={run}
      // Sent from here, not by React's form action, which resets the form afterwards: after
      // an error the ticked leads and the choices stay as they were (see lead-work.tsx).
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const data = new FormData(e.currentTarget);
        startTransition(() => run(data));
      }}
      noValidate
      onChange={(e) => {
        const target = e.target as unknown as HTMLInputElement;
        if (target.dataset.selectAll !== undefined) for (const b of boxes()) b.checked = target.checked;
        if (target.name === "ids" || target.dataset.selectAll !== undefined) sync();
      }}
    >
      <input type="hidden" name="back" value={back} />
      {children}
      <div className="adm-bulk" hidden={count === 0} role="region" aria-label={t.label}>
        <p ref={alert} className="adm-alert" role="alert" tabIndex={-1} hidden={!state?.error}>
          {state?.error ? (errorText[state.error] ?? errorText.unavailable) : ""}
        </p>
        <p className="adm-bulk-count" aria-live="polite">
          {count === 1 ? t.count_one : fill(t.count_many, { n: count })}
        </p>
        <Field id="adm-bulk-status" label={t.status}>
          {(p) => (
            <NativeSelect {...p} name="status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">{t.keep_status}</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statusText[s]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        {status === "closed" && (
          <Field id="adm-bulk-outcome" label={t.outcome}>
            {(p) => (
              <NativeSelect {...p} name="outcome" defaultValue="">
                <option value="" disabled>
                  {t.outcome}
                </option>
                {OUTCOMES.map((o) => (
                  <option key={o} value={o}>
                    {outcomeText[o]}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
        )}
        <Field id="adm-bulk-person" label={t.person}>
          {(p) => (
            <NativeSelect {...p} name="person" defaultValue="">
              <option value="">{t.keep_person}</option>
              <option value="me">{t.me}</option>
              <option value="none">{t.nobody}</option>
              {people.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <div className="adm-bulk-actions">
          <Button type="submit" loading={pending} disabled={count > BULK_MAX}>
            {pending ? t.applying : t.apply}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              for (const b of boxes()) b.checked = false;
              sync();
            }}
          >
            {t.clear}
          </Button>
          {/* C6: owners delete the ticked leads (30 at most); the dialog is drawn outside this form. */}
          {owner && count <= BULK_MAX && (
            <DeleteDialog pick={picked} codeAt={codeAt} label={t.delete} onDone={() => requestAnimationFrame(sync)} />
          )}
        </div>
      </div>
    </form>
  );
}
