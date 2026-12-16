"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  authenticatorOffAction,
  passwordAction,
  policyAction,
  retentionAction,
  type SettingsState,
} from "@/actions/settings";
import { CodeField } from "@/components/admin/code-field";
import {
  askForCode,
  CODE_PROBLEMS,
  codeTypedNow,
  useReady,
} from "@/components/admin/owner-dialogs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError } from "@/components/ui/field";
import { PasswordInput } from "@/components/admin/password-input";
import { adminText } from "@/lib/admin/text";
import type { OwnerProblem } from "@/lib/admin/owner-step";
import { RETENTION_CHOICES, type RetentionChoice } from "@/lib/admin/retention";

/*
 * The Settings page's forms (docs/admin-v2-plan.md C10, E2, I): the password, one's own
 * authenticator off, the firm's rule (owner), and the retention rule (owner, P4). Each sends to its Server Action
 * (src/actions/settings.ts), which checks everything again; success reloads the page
 * with its message. Errors are announced and focus moves to the field they concern.
 */

const t = adminText.settings;
const errorText = { ...adminText.owner.errors, ...t.errors } as Record<
  string,
  string
>;
type Action = (prev: SettingsState, form: FormData) => Promise<SettingsState>;

const FIELD_OF: Partial<Record<OwnerProblem, string>> = {
  password_short: "password",
  password_long: "password",
  password_weak: "password",
  password_same: "password",
  password_mismatch: "repeat",
  acknowledge: "acknowledged",
};
const placeOf = (e: OwnerProblem | undefined) =>
  !e ? null : CODE_PROBLEMS.includes(e) ? "code" : (FIELD_OF[e] ?? "alert");

/** One settings form: its action, the error's place, focus on the error, the busy state. */
function useSettingsForm(action: Action) {
  const [state, dispatch, pending] = useActionState(action, null);
  const [shown, setShown] = useState<number | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const error = state && state.n === shown ? state.error : undefined;
  const place = placeOf(error);
  useEffect(() => {
    if (!error || !form.current) return;
    const target =
      place === "alert"
        ? form.current.querySelector<HTMLElement>("[data-alert]")
        : form.current.querySelector<HTMLElement>("[aria-invalid=true]");
    target?.focus();
  }, [error, place, state]);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    if (String(data.get("code") ?? "").trim()) codeTypedNow();
    setShown((state?.n ?? 0) + 1);
    startTransition(() => dispatch(data));
  }
  const errorFor = (p: string) =>
    place === p && error ? errorText[error] : undefined;
  const alert =
    place === "alert" && error
      ? (errorText[error] ?? errorText.unavailable)
      : undefined;
  return { form, submit, pending, errorFor, alert, place };
}

function Alert({ message }: { message?: string }) {
  return (
    <p
      className="adm-alert"
      role="alert"
      tabIndex={-1}
      data-alert
      hidden={!message}
    >
      {message}
    </p>
  );
}

/** 7.1: a current code, then the new password twice. */
export function PasswordForm() {
  const { form, submit, pending, errorFor, alert } =
    useSettingsForm(passwordAction);
  const ready = useReady();
  return (
    <form
      ref={form}
      onSubmit={submit}
      className="adm-form adm-settings-form"
      noValidate
      data-ready={ready}
    >
      <Alert message={alert} />
      <CodeField id="adm-pw-code" error={errorFor("code")} />
      <Field
        id="adm-pw-new"
        label={t.password.new_label}
        required
        error={errorFor("password")}
      >
        {(p) => (
          <PasswordInput
            {...p}
            name="password"
            autoComplete="new-password"
            maxLength={200}
            placeholder={t.password.new_placeholder}
          />
        )}
      </Field>
      <Field
        id="adm-pw-repeat"
        label={t.password.repeat_label}
        required
        error={errorFor("repeat")}
      >
        {(p) => (
          <PasswordInput
            {...p}
            name="repeat"
            autoComplete="new-password"
            maxLength={200}
            placeholder={t.password.repeat_placeholder}
          />
        )}
      </Field>
      <div>
        <Button type="submit" loading={pending} disabled={ready === undefined}>
          {pending ? t.password.sending : t.password.submit}
        </Button>
      </div>
    </form>
  );
}

/** 7.2: staff, policy Optional: a current code, then the authenticator is removed. */
export function AuthenticatorOffForm() {
  const { form, submit, pending, errorFor, alert } = useSettingsForm(
    authenticatorOffAction,
  );
  const ready = useReady();
  return (
    <form
      ref={form}
      onSubmit={submit}
      className="adm-form adm-settings-form"
      noValidate
      data-ready={ready}
    >
      <Alert message={alert} />
      <p>{t.authenticator.turn_off_intro}</p>
      <CodeField id="adm-off-code" error={errorFor("code")} />
      <div>
        <Button
          type="submit"
          variant="outline"
          loading={pending}
          disabled={ready === undefined}
        >
          {pending ? t.authenticator.turning_off : t.authenticator.turn_off}
        </Button>
      </div>
    </form>
  );
}

/** 7.3 to 7.5: the firm's rule, the warning, the tick, and a code when the last is old. */
export function PolicyForm({
  policy,
  codeAt,
}: {
  policy: "required" | "optional";
  codeAt: number | null;
}) {
  const { form, submit, pending, errorFor, alert, place } =
    useSettingsForm(policyAction);
  const ready = useReady();
  const [ask] = useState(() => askForCode(codeAt));
  const ackError = errorFor("acknowledged");
  return (
    <form
      ref={form}
      onSubmit={submit}
      className="adm-form adm-settings-form"
      noValidate
      data-ready={ready}
    >
      <Alert message={alert} />
      <fieldset className="radio-group adm-policy">
        <legend className="adm-h3">{t.firm.legend}</legend>
        {(["required", "optional"] as const).map((v) => (
          <label key={v} className="adm-policy-option">
            <input
              type="radio"
              className="radio"
              name="policy"
              value={v}
              defaultChecked={policy === v}
            />
            <span>
              <span className="adm-policy-name">{t.firm.rules[v]}</span>
              <span className="adm-policy-hint">
                {v === "required" ? t.firm.required_hint : t.firm.optional_hint}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="adm-warning" role="note">
        <p className="adm-warning-title">{t.firm.warning_title}</p>
        <p>{t.firm.warning}</p>
      </div>
      <div className="field">
        <Checkbox
          id="adm-policy-ack"
          name="acknowledged"
          label={t.firm.acknowledge}
          aria-invalid={ackError ? true : undefined}
          aria-describedby={ackError ? "adm-policy-ack-error" : undefined}
        />
        {ackError && (
          <FieldError id="adm-policy-ack-error">{ackError}</FieldError>
        )}
      </div>
      {(ask || place === "code") && (
        <div className="adm-dialog-code">
          <p>{adminText.owner.code_intro}</p>
          <CodeField id="adm-policy-code" error={errorFor("code")} />
        </div>
      )}
      <div>
        <Button type="submit" loading={pending} disabled={ready === undefined}>
          {pending ? t.firm.sending : t.firm.submit}
        </Button>
      </div>
    </form>
  );
}

/**
 * After v2 (P4): the retention rule (owner): off, 12, 24 or 36 months, what happens, and
 * a code when the last one is older than 5 minutes (as for the sign-in rule).
 */
export function RetentionForm({
  choice,
  codeAt,
}: {
  choice: RetentionChoice;
  codeAt: number | null;
}) {
  const r = t.retention;
  const { form, submit, pending, errorFor, alert, place } =
    useSettingsForm(retentionAction);
  const ready = useReady();
  const [ask] = useState(() => askForCode(codeAt));
  return (
    <form
      ref={form}
      onSubmit={submit}
      className="adm-form adm-settings-form"
      noValidate
      data-ready={ready}
    >
      <Alert message={alert} />
      <fieldset className="radio-group adm-policy">
        <legend className="adm-h3">{r.legend}</legend>
        {RETENTION_CHOICES.map((v) => (
          <label key={v} className="adm-policy-option">
            <input
              type="radio"
              className="radio"
              name="months"
              value={v}
              defaultChecked={choice === v}
            />
            <span className="adm-policy-name">{r.rules[v]}</span>
          </label>
        ))}
      </fieldset>
      <div className="adm-warning" role="note">
        <p className="adm-warning-title">{r.note_title}</p>
        <p>{r.note}</p>
      </div>
      {(ask || place === "code") && (
        <div className="adm-dialog-code">
          <p>{adminText.owner.code_intro}</p>
          <CodeField id="adm-retention-code" error={errorFor("code")} />
        </div>
      )}
      <div>
        <Button type="submit" loading={pending} disabled={ready === undefined}>
          {pending ? r.sending : r.submit}
        </Button>
      </div>
    </form>
  );
}
