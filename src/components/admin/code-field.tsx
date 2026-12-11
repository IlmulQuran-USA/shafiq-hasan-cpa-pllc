"use client";

import { useEffect, useRef, useState } from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { adminText } from "@/lib/admin/text";

/*
 * The admin's 6-digit code field (DESIGN.md "Code field"): every screen that asks for a
 * code uses this one, the sign-in steps and the owner's fresh code before an export or a
 * delete (docs/admin-v2-plan.md L2).
 */

const t = adminText;

const CODE_DIGITS = 6;
const onlyDigits = (value: string) => value.replace(/\D/g, "").slice(0, CODE_DIGITS);

/**
 * The 6-digit code (DESIGN.md §7, "Code field"): six boxes, three, a gap, three, as wide
 * as the button under it. It is ONE real input (name="code", one label, one error), so a
 * phone's code auto-fill, a password manager, a paste and a screen reader all meet a
 * normal text field. The input lies over the whole row with its own text and caret made
 * transparent; the boxes are drawn on top (aria-hidden, they let clicks through) from the
 * same value. Only digits are kept, six at most: "123 456" becomes "123456". The server
 * checks the code again (src/lib/admin/auth-steps.ts); nothing is sent until the button.
 */
export function CodeField({ id = "adm-code", error }: { id?: string; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [all, setAll] = useState(false);
  const keep = (el: HTMLInputElement) => {
    const clean = onlyDigits(el.value);
    if (el.value !== clean) el.value = clean;
    setCode(clean);
  };
  // The input's own text is invisible, so its caret stays at the end, where the marked
  // box is: a tap on a box or an arrow key cannot put a digit somewhere unseen. Selecting
  // the whole code is kept (it is shown on every box), so typing or pasting replaces it.
  const caretAtEnd = (el: HTMLInputElement) => {
    const end = el.value.length;
    const whole = end > 0 && el.selectionStart === 0 && el.selectionEnd === end;
    setAll(whole);
    if (!whole && (el.selectionStart !== end || el.selectionEnd !== end)) el.setSelectionRange(end, end);
  };
  // Digits typed or filled in before React took over (the page is server-rendered first).
  useEffect(() => {
    if (input.current?.value) keep(input.current);
  }, []);
  const next = Math.min(code.length, CODE_DIGITS - 1);
  return (
    <Field id={id} label={t.code.label} required error={error}>
      {(p) => (
        <div className="adm-otp">
          <Input
            {...p}
            ref={input}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={12}
            className="adm-otp-input"
            spellCheck={false}
            autoCorrect="off"
            onInput={(e) => {
              // Changing the value in the middle of a composition (some Android keyboards)
              // can repeat characters; it is cleaned when the composition ends.
              if (!(e.nativeEvent as InputEvent).isComposing) keep(e.currentTarget);
            }}
            onCompositionEnd={(e) => keep(e.currentTarget)}
            // Some password managers set the value without an input event.
            onFocus={(e) => keep(e.currentTarget)}
            onBlur={(e) => keep(e.currentTarget)}
            onKeyUp={(e) => keep(e.currentTarget)}
            onSelect={(e) => caretAtEnd(e.currentTarget)}
            onClick={(e) => caretAtEnd(e.currentTarget)}
            onPaste={(e) => {
              // A whole code pasted replaces what is there (appending to a full field would
              // keep the old digits). Shorter pastes go in where the caret is, as usual.
              const digits = e.clipboardData.getData("text").replace(/\D/g, "");
              if (digits.length < CODE_DIGITS) return;
              e.preventDefault();
              e.currentTarget.value = digits;
              keep(e.currentTarget);
            }}
          />
          <span className="adm-otp-boxes" aria-hidden="true" data-all={all ? "" : undefined}>
            {Array.from({ length: CODE_DIGITS }, (_, i) => (
              <span key={i} className="adm-otp-box" data-next={i === next ? "" : undefined}>
                {code[i] ?? ""}
              </span>
            ))}
          </span>
        </div>
      )}
    </Field>
  );
}
