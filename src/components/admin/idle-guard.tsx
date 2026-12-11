"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/admin/owner-dialogs";
import { Button } from "@/components/ui/button";
import { fill } from "@/lib/admin/format";
import { adminText } from "@/lib/admin/text";

/*
 * Idle sign-out (docs/admin-v2-plan.md L3, agreed as 60 minutes, the warning at 58): an
 * office computer left open must not keep the leads on screen for the session's 8 hours.
 * Activity (a click, a tap, a key, the wheel) in any admin tab of this browser counts:
 * the tabs share the time of the last one (localStorage, admin pages only). At 58 minutes
 * a dialog warns and counts down; at 60 the page posts the sign-out form, which ends the
 * session on the server (/admin/logout) and opens the sign-in page with a note. A tab
 * that was asleep in the background signs out as soon as it wakes past the limit.
 */

const LIMIT_MS = 60 * 60 * 1000;
const WARN_MS = 58 * 60 * 1000;
const KEY = "adm-last-activity";
const EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
const t = adminText.idle;

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function IdleGuard() {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const warning = useRef(false);
  const last = useRef(0);
  const [left, setLeft] = useState(LIMIT_MS - WARN_MS);

  useEffect(() => {
    const shared = () => {
      try {
        return Number(localStorage.getItem(KEY)) || 0;
      } catch {
        return 0;
      }
    };
    const mark = (force = false) => {
      const now = Date.now();
      // Once the warning shows, only its own buttons keep the session (not a stray key).
      if (warning.current && !force) return;
      if (!force && now - last.current < 5_000) return;
      last.current = now;
      try {
        localStorage.setItem(KEY, String(now));
      } catch {
        // Private mode without storage: this tab keeps its own time.
      }
    };
    const tick = () => {
      const idle = Date.now() - Math.max(last.current, shared());
      if (idle >= LIMIT_MS) {
        form.current?.requestSubmit();
        return;
      }
      if (idle >= WARN_MS) {
        setLeft(LIMIT_MS - idle);
        if (!warning.current) {
          warning.current = true;
          dialog.current?.showModal();
        }
      } else if (warning.current) {
        // Another tab was used: this one's warning goes away.
        warning.current = false;
        dialog.current?.close();
      }
    };
    const onActivity = () => mark();
    mark(true);
    for (const e of EVENTS) window.addEventListener(e, onActivity, { passive: true, capture: true });
    window.addEventListener("storage", tick);
    document.addEventListener("visibilitychange", tick);
    const timer = window.setInterval(tick, 1_000);
    // Counting from now: the e2e test waits for this mark before it moves the clock.
    form.current?.setAttribute("data-armed", "");
    return () => {
      for (const e of EVENTS) window.removeEventListener(e, onActivity, { capture: true });
      window.removeEventListener("storage", tick);
      document.removeEventListener("visibilitychange", tick);
      window.clearInterval(timer);
    };
  }, []);

  const stay = () => {
    warning.current = false;
    last.current = Date.now();
    try {
      localStorage.setItem(KEY, String(last.current));
    } catch {
      // As above.
    }
    if (dialog.current?.open) dialog.current.close();
  };

  return (
    <>
      <form ref={form} method="post" action="/admin/logout" hidden data-idle="">
        <input type="hidden" name="reason" value="idle" />
      </form>
      <Dialog dialogRef={dialog} title={t.title} busy={false} onClosed={stay}>
        <p className="adm-idle-text">{fill(t.body, { time: clock(left) })}</p>
        <div className="adm-dialog-actions">
          <Button type="button" onClick={stay}>
            {t.stay}
          </Button>
          <Button type="button" variant="outline" onClick={() => form.current?.requestSubmit()}>
            {t.sign_out}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
