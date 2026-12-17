"use client";

import { Eye, EyeOff } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { adminText } from "@/lib/admin/text";

/**
 * A password field with a button that shows or hides what was typed (DESIGN.md §7).
 * The button keeps one label and says its state with aria-pressed. The field goes
 * back to hidden when its form is sent, so a password is never left on screen.
 */
export function PasswordInput(props: Omit<ComponentProps<"input">, "type">) {
  const input = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const hide = () => setShown(false);
    form.addEventListener("submit", hide);
    return () => form.removeEventListener("submit", hide);
  }, []);
  return (
    <div className="adm-password">
      <Input {...props} ref={input} type={shown ? "text" : "password"} className="adm-password-input" />
      <button
        type="button"
        className="adm-password-toggle"
        aria-label={adminText.password_toggle}
        aria-pressed={shown}
        aria-controls={props.id}
        onClick={() => setShown((s) => !s)}
      >
        {shown ? <EyeOff aria-hidden="true" focusable="false" /> : <Eye aria-hidden="true" focusable="false" />}
      </button>
    </div>
  );
}
