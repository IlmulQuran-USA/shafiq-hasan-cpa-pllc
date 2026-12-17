"use client";

import { Check, Copy } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { TurnstileBox } from "@/components/forms/turnstile-box";
import { CodeField } from "@/components/admin/code-field";
import { PasswordInput } from "@/components/admin/password-input";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { AuthFormState } from "@/lib/admin/auth-state";
import { adminText } from "@/lib/admin/text";

/*
 * The sign-in screens' forms (docs/04-ARCHITECTURE.md "Admin"). Each sends its step to
 * POST /admin/session/<step> and gets JSON back (src/lib/admin/auth-state.ts). While it
 * runs the button shows a spinner and is blocked. An error is announced (role="alert")
 * and focus moves to the field it concerns. On `go` the next page is loaded in full.
 */

const t = adminText;

type Step = "sign-in" | "code" | "enrol" | "forgot" | "confirm" | "set-password";

function useStep(step: Step) {
  const [state, setState] = useState<AuthFormState>(null);
  const [pending, setPending] = useState(false);
  const going = Boolean(state?.go);
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || going) return;
    const body = new FormData(event.currentTarget);
    const n = state?.n ?? 0;
    body.set("n", String(n));
    setPending(true);
    let next: AuthFormState;
    try {
      const res = await fetch(`/admin/session/${step}`, { method: "POST", body, credentials: "same-origin" });
      next = res.ok ? ((await res.json()) as AuthFormState) : { error: "unavailable", n: n + 1 };
    } catch {
      next = { error: "unavailable", n: n + 1 };
    }
    if (next?.go) window.location.assign(new URL(next.go, window.location.origin).href);
    setState(next);
    setPending(false);
  }
  // The button keeps its spinner until the next page arrives.
  return { state, onSubmit, busy: pending || going, action: `/admin/session/${step}` };
}

/**
 * Blocked until this form's script runs (`ready`): sent before that, the browser would
 * show the step's JSON answer. A blocked default button also stops Enter from sending.
 */
function Submit({
  label,
  sending,
  busy,
  ready,
}: {
  label: string;
  sending: string;
  busy: boolean;
  ready: string | undefined;
}) {
  return (
    <Button type="submit" loading={busy} disabled={ready === undefined} className="adm-submit">
      {busy ? sending : label}
    </Button>
  );
}

const noSubscribe = () => () => {};
/** Marks the form once React has taken over (e2e waits for it before typing). */
function useReady() {
  return useSyncExternalStore(
    noSubscribe,
    () => "",
    () => undefined,
  );
}

/** After an answer: focus the field with the error (or the alert), once per answer. */
function useFocusOnError(state: AuthFormState, form: React.RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    if (!state?.error || !form.current) return;
    const target =
      (state.field && form.current.querySelector<HTMLElement>(`[name="${state.field}"]`)) ||
      form.current.querySelector<HTMLElement>("[data-alert]");
    target?.focus();
  }, [state, form]);
}

function FormAlert({ message }: { message?: string }) {
  return (
    <p className="adm-alert" role="alert" tabIndex={-1} data-alert hidden={!message}>
      {message}
    </p>
  );
}

const pick = (map: Record<string, string>, key?: string) => (key ? map[key] : undefined);

/* ── Password ───────────────────────────────────────────────────────────────── */

export function SignInForm({ siteKey }: { siteKey: string | null }) {
  const { state, onSubmit, busy, action } = useStep("sign-in");
  const ready = useReady();
  const form = useRef<HTMLFormElement>(null);
  const [token, setToken] = useState("");
  useFocusOnError(state, form);
  const errors = t.sign_in.errors as Record<string, string>;
  // "email" and "password" (empty fields) show under the field; every other answer above the form.
  const onField = state?.error === "email" || state?.error === "password";
  const general = state?.error && !onField ? pick(errors, state.error) : undefined;
  return (
    <form
      ref={form}
      method="post"
      action={action}
      onSubmit={onSubmit}
      className="adm-form"
      noValidate
      data-ready={ready}
    >
      <FormAlert message={general} />
      <Field
        id="adm-email"
        label={t.sign_in.email}
        required
        error={state?.error === "email" ? errors.email : undefined}
      >
        {(p) => (
          <Input {...p} name="email" type="email" autoComplete="username" maxLength={254} spellCheck={false} placeholder={t.sign_in.email_placeholder} />
        )}
      </Field>
      <Field
        id="adm-password"
        label={t.sign_in.password_label}
        required
        error={state?.error === "password" ? errors.password : undefined}
      >
        {(p) => <PasswordInput {...p} name="password" autoComplete="current-password" maxLength={200} placeholder={t.sign_in.password_placeholder} />}
      </Field>
      {siteKey && (
        <div className="adm-check" aria-label={t.sign_in.check} role="group">
          <TurnstileBox
            siteKey={siteKey}
            active
            resetKey={state?.n ?? 0}
            onToken={setToken}
            onLost={() => setToken("")}
          />
        </div>
      )}
      <input type="hidden" name="captcha" value={token} />
      <Submit label={t.sign_in.button} sending={t.sign_in.sending} busy={busy} ready={ready} />
      <p className="adm-aside">
        <Link href="/admin/login?view=forgot" prefetch={false}>
          {t.sign_in.forgot}
        </Link>
      </p>
    </form>
  );
}

/* ── Code (an authenticator is set up) ──────────────────────────────────────── */

export function CodeForm({ next }: { next: string | null }) {
  const { state, onSubmit, busy, action } = useStep("code");
  const ready = useReady();
  const form = useRef<HTMLFormElement>(null);
  useFocusOnError(state, form);
  const errors = t.code.errors as Record<string, string>;
  return (
    <>
      <form
        ref={form}
        method="post"
        action={action}
        onSubmit={onSubmit}
        className="adm-form"
        noValidate
        data-ready={ready}
      >
        <FormAlert message={state?.field ? undefined : pick(errors, state?.error)} />
        <CodeField error={state?.field ? pick(errors, state.error) : undefined} />
        {next && <input type="hidden" name="next" value={next} />}
        <Submit label={t.code.button} sending={t.code.sending} busy={busy} ready={ready} />
      </form>
      <p className="adm-aside">{t.code.lost_phone}</p>
      <SignOutForm className="adm-aside">
        {(pending) => <LinkSubmit pending={pending}>{t.code.other_account}</LinkSubmit>}
      </SignOutForm>
    </>
  );
}

/* ── First-time authenticator set-up ────────────────────────────────────────── */

export function EnrolForm({
  factorId,
  qr,
  secret,
  next,
  signOutLink = true,
}: {
  factorId: string;
  qr: string;
  secret: string;
  next: string | null;
  /** "Use a different account": on the sign-in page, not on the Settings set-up page. */
  signOutLink?: boolean;
}) {
  const { state, onSubmit, busy, action } = useStep("enrol");
  const ready = useReady();
  const form = useRef<HTMLFormElement>(null);
  const [copied, setCopied] = useState(false);
  useFocusOnError(state, form);
  const errors = { ...t.code.errors, ...t.enrol.errors } as Record<string, string>;
  const grouped = secret.match(/.{1,4}/g)?.join(" ") ?? secret;
  return (
    <>
      <ol className="adm-steps">
        <li>{t.enrol.step_app}</li>
        <li>
          {t.enrol.step_scan}
          {/* An SVG data URL from Supabase; next/image adds nothing for it. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt={t.enrol.qr_alt} width={184} height={184} className="adm-qr" />
          <span className="adm-manual">{t.enrol.manual}</span>
          <span className="adm-secret-row">
            <code className="adm-secret" data-testid="totp-secret">
              {grouped}
            </code>
            <button
              type="button"
              className="adm-copy"
              onClick={() =>
                navigator.clipboard?.writeText(secret).then(
                  () => setCopied(true),
                  () => setCopied(false),
                )
              }
            >
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              <span>{copied ? t.enrol.copied : t.enrol.copy}</span>
            </button>
          </span>
        </li>
        <li>
          {t.enrol.step_code}
          <span className="adm-note">{t.enrol.rescan}</span>
        </li>
      </ol>
      <form
        ref={form}
        method="post"
        action={action}
        onSubmit={onSubmit}
        className="adm-form"
        noValidate
        data-ready={ready}
      >
        <FormAlert message={state?.field ? undefined : pick(errors, state?.error)} />
        <input type="hidden" name="factor" value={factorId} />
        {next && <input type="hidden" name="next" value={next} />}
        <CodeField error={state?.field ? pick(errors, state.error) : undefined} />
        <Submit label={t.enrol.button} sending={t.enrol.sending} busy={busy} ready={ready} />
      </form>
      {signOutLink && (
        <SignOutForm className="adm-aside">
          {(pending) => <LinkSubmit pending={pending}>{t.code.other_account}</LinkSubmit>}
        </SignOutForm>
      )}
    </>
  );
}

/* ── Forgot password ────────────────────────────────────────────────────────── */

export function ForgotForm({ siteKey }: { siteKey: string | null }) {
  const { state, onSubmit, busy, action } = useStep("forgot");
  const ready = useReady();
  const form = useRef<HTMLFormElement>(null);
  const [token, setToken] = useState("");
  useFocusOnError(state, form);
  const errors = t.sign_in.errors as Record<string, string>;
  if (state?.done) {
    return (
      <div className="adm-form">
        <p className="adm-success" role="status">
          {t.forgot.sent}
        </p>
        <p className="adm-aside">
          <Link href="/admin/login" prefetch={false}>
            {t.forgot.back}
          </Link>
        </p>
      </div>
    );
  }
  return (
    <form
      ref={form}
      method="post"
      action={action}
      onSubmit={onSubmit}
      className="adm-form"
      noValidate
      data-ready={ready}
    >
      <FormAlert message={state?.field ? undefined : pick(errors, state?.error)} />
      <Field id="adm-email" label={t.forgot.email} required error={state?.field === "email" ? errors.email : undefined}>
        {(p) => (
          <Input {...p} name="email" type="email" autoComplete="username" maxLength={254} spellCheck={false} placeholder={t.forgot.email_placeholder} />
        )}
      </Field>
      {siteKey && (
        <div className="adm-check" aria-label={t.sign_in.check} role="group">
          <TurnstileBox
            siteKey={siteKey}
            active
            resetKey={state?.n ?? 0}
            onToken={setToken}
            onLost={() => setToken("")}
          />
        </div>
      )}
      <input type="hidden" name="captcha" value={token} />
      <Submit label={t.forgot.button} sending={t.forgot.sending} busy={busy} ready={ready} />
      <p className="adm-aside">
        <Link href="/admin/login" prefetch={false}>
          {t.forgot.back}
        </Link>
      </p>
    </form>
  );
}

/* ── Invitation / reset link ────────────────────────────────────────────────── */

export function ConfirmForm({ tokenHash, type }: { tokenHash: string; type: "invite" | "recovery" }) {
  const { state, onSubmit, busy, action } = useStep("confirm");
  const ready = useReady();
  const form = useRef<HTMLFormElement>(null);
  useFocusOnError(state, form);
  const errors = t.confirm.errors as Record<string, string>;
  return (
    <form
      ref={form}
      method="post"
      action={action}
      onSubmit={onSubmit}
      className="adm-form"
      noValidate
      data-ready={ready}
    >
      <FormAlert message={pick(errors, state?.error)} />
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      <Submit label={t.confirm.button} sending={t.confirm.sending} busy={busy} ready={ready} />
      {state?.error && (
        <p className="adm-aside">
          <Link href="/admin/login" prefetch={false}>
            {t.confirm.back}
          </Link>
        </p>
      )}
    </form>
  );
}

/* ── New password ───────────────────────────────────────────────────────────── */

export function SetPasswordForm() {
  const { state, onSubmit, busy, action } = useStep("set-password");
  const ready = useReady();
  const form = useRef<HTMLFormElement>(null);
  useFocusOnError(state, form);
  const errors = t.set_password.errors as Record<string, string>;
  const err = (name: string) => (state?.field === name ? pick(errors, state.error) : undefined);
  return (
    <form
      ref={form}
      method="post"
      action={action}
      onSubmit={onSubmit}
      className="adm-form"
      noValidate
      data-ready={ready}
    >
      <FormAlert message={state?.field ? undefined : pick(errors, state?.error)} />
      <Field id="adm-new-password" label={t.set_password.password} required error={err("password")}>
        {(p) => (
          <PasswordInput {...p} name="password" autoComplete="new-password" minLength={12} maxLength={72} placeholder={t.set_password.password_placeholder} />
        )}
      </Field>
      <Field id="adm-repeat" label={t.set_password.repeat} required error={err("repeat")}>
        {(p) => (
          <PasswordInput {...p} name="repeat" autoComplete="new-password" minLength={12} maxLength={72} placeholder={t.set_password.repeat_placeholder} />
        )}
      </Field>
      <Submit label={t.set_password.button} sending={t.set_password.sending} busy={busy} ready={ready} />
    </form>
  );
}

/* ── Sign out (admin header) ────────────────────────────────────────────────── */

/**
 * Sign out: a plain form POST to /admin/logout, which answers with a full page load of
 * the sign-in page. Every page the browser kept in memory (and the router's cache) is
 * dropped, so no lead can be seen after sign-out. While it runs the button is blocked
 * and shows the spinner.
 */
function SignOutForm({ className, children }: { className?: string; children: (pending: boolean) => ReactNode }) {
  const [pending, setPending] = useState(false);
  return (
    // The spinner (and the blocked button) come one tick later: a submit button disabled
    // during its own submit event stops WebKit from sending the form.
    <form
      method="post"
      action="/admin/logout"
      className={className}
      onSubmit={() => setTimeout(() => setPending(true), 0)}
    >
      {children(pending)}
    </form>
  );
}

function LinkSubmit({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button type="submit" className="adm-link-button" disabled={pending} aria-busy={pending || undefined}>
      {pending && <Spinner />}
      {children}
    </button>
  );
}

export function SignOutButton({ children }: { children: ReactNode }) {
  return (
    <SignOutForm>
      {(pending) => (
        <Button type="submit" variant="outline" loading={pending} className="adm-signout">
          {children}
        </Button>
      )}
    </SignOutForm>
  );
}
