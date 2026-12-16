"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { teamAction } from "@/actions/team";
import { CodeField } from "@/components/admin/code-field";
import {
  askForCode,
  CODE_PROBLEMS,
  codeTypedNow,
  Dialog,
  ReasonField,
  useReady,
} from "@/components/admin/owner-dialogs";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { fill } from "@/lib/admin/format";
import { adminText } from "@/lib/admin/text";
import type { OwnerProblem } from "@/lib/admin/owner-step";
import type { TeamRow } from "@/lib/admin/team";

/*
 * The Team page's dialogs (docs/admin-v2-plan.md C8, I): invite, role, remove (and the
 * block's retry), restore (and the unblock's retry), reset an authenticator, send an
 * invitation again, withdraw it. Each is a native <dialog> (src/components/admin/
 * owner-dialogs.tsx): focus stays inside, Escape closes it, focus returns to its button;
 * full screen on a phone. The code field shows when the last code is more than 5 minutes
 * old, or when the database asks for one. Every check is made again on the server
 * (src/actions/team.ts) and in the database.
 */

const t = adminText.team;
const errorText = { ...adminText.owner.errors, ...t.errors } as Record<string, string>;
const roles = adminText.header.roles;

export type TeamOp = "invite" | "role" | "remove" | "restore" | "resend" | "withdraw" | "reset";

/** Where a refusal is shown: next to its field, or in the alert at the top. */
function placeOf(error: OwnerProblem | undefined) {
  if (!error) return null;
  if (error === "reason" || error === "email" || error === "name") return error;
  if (CODE_PROBLEMS.includes(error)) return "code";
  return "alert";
}

type Place = ReturnType<typeof placeOf>;

export function TeamDialog({
  op,
  user,
  label,
  title,
  intro,
  submit,
  sending,
  codeAt,
  danger = false,
  primary = false,
  fields,
}: {
  op: TeamOp;
  /** The person the change is about (none for an invitation). */
  user?: string;
  label: string;
  title: string;
  intro: string;
  submit: string;
  sending: string;
  codeAt: number | null;
  danger?: boolean;
  /** The page's one main button (Invite). */
  primary?: boolean;
  fields?: (errorFor: (place: Exclude<Place, null>) => string | undefined, round: number) => ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const [state, dispatch, pending] = useActionState(teamAction, null);
  const [ask, setAsk] = useState(false);
  const [round, setRound] = useState(0);
  const [shown, setShown] = useState<number | null>(null);
  const ready = useReady();
  const titleId = useId();

  const error = state && state.n === shown ? state.error : undefined;
  const place = placeOf(error);
  // Success is a redirect to the Team page with its message: the action ends without a
  // new answer, and the dialog closes over the new list.
  const wasPending = useRef(false);
  useEffect(() => {
    if (pending) {
      wasPending.current = true;
      return;
    }
    if (!wasPending.current) return;
    wasPending.current = false;
    if ((state?.n ?? 0) < (shown ?? 0)) dialog.current?.close();
  }, [pending, state, shown]);
  useEffect(() => {
    if (!error) return;
    if (place === "alert") alertRef.current?.focus();
    else formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [error, place, state]);

  function open() {
    setAsk(askForCode(codeAt));
    setShown(null);
    setRound((r) => r + 1);
    dialog.current?.showModal();
  }

  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    if (String(data.get("code") ?? "").trim()) codeTypedNow();
    if (data.has("code")) setAsk(true);
    setShown((state?.n ?? 0) + 1);
    startTransition(() => dispatch(data));
  }

  const errorFor = (p: Exclude<Place, null>) => (place === p && error ? errorText[error] : undefined);
  return (
    <>
      <Button
        type="button"
        variant={primary ? "primary" : "outline"}
        className={danger ? "adm-danger-outline" : primary ? undefined : "adm-team-action"}
        onClick={open}
        aria-haspopup="dialog"
        data-ready={ready}
        data-op={op}
      >
        {label}
      </Button>
      <Dialog dialogRef={dialog} title={title} busy={pending}>
        <form
          key={round}
          ref={formRef}
          className="adm-form adm-dialog-form"
          onSubmit={send}
          noValidate
          aria-describedby={titleId}
        >
          <p ref={alertRef} className="adm-alert" role="alert" tabIndex={-1} hidden={place !== "alert"}>
            {place === "alert" && error ? (errorText[error] ?? errorText.unavailable) : ""}
          </p>
          <p id={titleId}>{intro}</p>
          <input type="hidden" name="op" value={op} />
          {user && <input type="hidden" name="user" value={user} />}
          {fields?.(errorFor, round)}
          {(ask || place === "code") && (
            <div className="adm-dialog-code">
              <p>{adminText.owner.code_intro}</p>
              <CodeField id={`adm-team-code-${op}-${round}`} error={errorFor("code")} />
            </div>
          )}
          <div className="adm-dialog-actions">
            <Button type="submit" className={danger ? "adm-danger" : undefined} loading={pending}>
              {pending ? sending : submit}
            </Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => dialog.current?.close()}>
              {adminText.owner.cancel}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

/** The role choice of an invitation, a role change and a restore. */
export function RoleField({ id, value }: { id: string; value?: "owner" | "staff" | null }) {
  return (
    <Field id={id} label={t.invite.role_label} required>
      {(p) => (
        <NativeSelect {...p} name="role" defaultValue={value ?? "staff"}>
          <option value="staff">{roles.staff}</option>
          <option value="owner">{roles.owner}</option>
        </NativeSelect>
      )}
    </Field>
  );
}

/** "Invite a person": name, email and role. */
export function InviteDialog({ codeAt }: { codeAt: number | null }) {
  return (
    <TeamDialog
      op="invite"
      primary
      label={t.invite_button}
      title={t.invite.title}
      intro={t.invite.intro}
      submit={t.invite.submit}
      sending={t.invite.sending}
      codeAt={codeAt}
      fields={(errorFor, round) => (
        <>
          <Field
            id={`adm-inv-name-${round}`}
            label={t.invite.name_label}
            hint={t.invite.name_hint}
            required
            error={errorFor("name")}
          >
            {(p) => <Input {...p} name="name" autoComplete="off" maxLength={100} placeholder={t.invite.name_placeholder} />}
          </Field>
          <Field id={`adm-inv-email-${round}`} label={t.invite.email_label} required error={errorFor("email")}>
            {(p) => (
              <Input {...p} name="email" type="email" autoComplete="off" spellCheck={false} maxLength={254} placeholder={t.invite.email_placeholder} />
            )}
          </Field>
          <RoleField id={`adm-inv-role-${round}`} />
        </>
      )}
    />
  );
}

/**
 * One person's buttons, from their row (plain data, so the server page can pass it):
 * - a current member: role; reset the authenticator (someone else's, when they have
 *   one); remove (someone else, who accepted); for an invitation nobody accepted yet,
 *   send it again or withdraw it; "Unblock sign-in" when the block stayed after a restore;
 * - a former member: restore; "Block sign-in" when the block did not work at removal.
 * Owners themselves are refused by the database where the rules say so (the last owner).
 */
export function RowActions({ row, me, codeAt }: { row: TeamRow; me: string; codeAt: number | null }) {
  const name = row.name;
  const self = row.userId === me;
  const common = { user: row.userId, codeAt };
  const reason = (errorFor: (p: "reason") => string | undefined, round: number) => (
    <ReasonField
      id={`adm-rm-reason-${round}`}
      label={t.remove.reason_label}
      hint={t.remove.reason_hint}
      placeholder={t.remove.reason_placeholder}
      error={errorFor("reason")}
    />
  );
  const role = (_: unknown, round: number) => <RoleField id={`adm-role-${row.userId}-${round}`} value={row.role} />;

  if (row.removed) {
    return (
      <div className="adm-team-actions" role="group" aria-label={fill(t.actions_for, { name })}>
        <TeamDialog
          {...common}
          op="restore"
          label={t.restore_button}
          title={fill(t.restore.title, { name })}
          intro={t.restore.intro}
          submit={t.restore.submit}
          sending={t.restore.sending}
          fields={role}
        />
        {!row.banned && (
          <TeamDialog
            {...common}
            op="remove"
            label={t.block}
            title={fill(t.remove.block_title, { name })}
            intro={t.remove.block_intro}
            submit={t.remove.block_submit}
            sending={t.remove.sending}
            fields={reason}
          />
        )}
      </div>
    );
  }
  return (
    <div className="adm-team-actions" role="group" aria-label={fill(t.actions_for, { name })}>
      <TeamDialog
        {...common}
        op="role"
        label={t.change_role}
        title={fill(t.role.title, { name })}
        intro={t.role.intro}
        submit={t.role.submit}
        sending={t.role.sending}
        fields={role}
      />
      {row.banned && (
        <TeamDialog
          {...common}
          op="restore"
          label={t.unblock}
          title={fill(t.restore.unblock_title, { name })}
          intro={t.restore.unblock_intro}
          submit={t.restore.unblock_submit}
          sending={t.restore.sending}
          fields={role}
        />
      )}
      {!self && row.hasFactor && (
        <TeamDialog
          {...common}
          op="reset"
          label={t.reset_button}
          title={fill(t.reset.title, { name })}
          intro={t.reset.intro}
          submit={t.reset.submit}
          sending={t.reset.sending}
        />
      )}
      {!self && !row.accepted && (
        <>
          <TeamDialog
            {...common}
            op="resend"
            label={t.resend_button}
            title={fill(t.resend.title, { name })}
            intro={fill(t.resend.intro, { email: row.email })}
            submit={t.resend.submit}
            sending={t.resend.sending}
          />
          <TeamDialog
            {...common}
            op="withdraw"
            danger
            label={t.withdraw_button}
            title={fill(t.withdraw.title, { name })}
            intro={t.withdraw.intro}
            submit={t.withdraw.submit}
            sending={t.withdraw.sending}
          />
        </>
      )}
      {!self && row.accepted && (
        <TeamDialog
          {...common}
          op="remove"
          danger
          label={t.remove_button}
          title={fill(t.remove.title, { name })}
          intro={t.remove.intro}
          submit={t.remove.submit}
          sending={t.remove.sending}
          fields={reason}
        />
      )}
    </div>
  );
}
