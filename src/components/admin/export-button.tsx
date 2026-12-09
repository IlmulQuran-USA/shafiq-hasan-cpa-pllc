"use client";

import { Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import type { LeadStatus } from "@/lib/admin/format";
import { adminText } from "@/lib/admin/text";
import { TIMED_OUT } from "@/lib/admin/http";

const t = adminText.export;
const noSubscribe = () => () => {};

/**
 * "Export CSV": a form that POSTs to /admin/leads/export (same origin only). Before the
 * page's JavaScript has loaded, the browser sends it as a plain form and saves the file
 * the answer carries. Afterwards it is sent by fetch instead, with a spinner while the
 * file is prepared and an announced message if it fails; a session that ended sends the
 * person to the sign-in page.
 */
export function ExportButton({ status, disabled }: { status: LeadStatus | null; disabled: boolean }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const router = useRouter();
  // "" once this form's script is running (the same marker as the sign-in forms).
  const ready = useSyncExternalStore(noSubscribe, () => "", () => undefined);

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      const body = new FormData(event.currentTarget);
      const res = await fetch("/admin/leads/export", { method: "POST", body, credentials: "same-origin" });
      if (res.status === 401) {
        router.push(TIMED_OUT);
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? `${t.file}.csv`;
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setFailed(true);
      requestAnimationFrame(() => alertRef.current?.focus());
    } finally {
      setBusy(false);
    }
  }

  return (
    <form method="post" action="/admin/leads/export" className="adm-export" onSubmit={run} data-ready={ready}>
      {status && <input type="hidden" name="status" value={status} />}
      <Button type="submit" variant="outline" loading={busy} disabled={disabled || busy} aria-describedby="adm-export-hint">
        {!busy && <Download aria-hidden="true" />}
        {busy ? t.sending : t.button}
      </Button>
      <p id="adm-export-hint" className="adm-export-hint">
        {t.hint}
      </p>
      <p ref={alertRef} className="adm-alert" role="alert" tabIndex={-1} hidden={!failed}>
        {adminText.unavailable.body}
      </p>
    </form>
  );
}
