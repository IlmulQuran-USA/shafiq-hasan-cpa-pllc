"use client";

import { Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { LeadStatus } from "@/lib/admin/format";
import { adminText } from "@/lib/admin/text";

const t = adminText.export;

/**
 * "Export CSV": POSTs to /admin/leads/export (same origin only), shows a spinner while
 * the file is prepared, then hands the browser the file. A failure is announced; a
 * session that ended sends the person to the sign-in page.
 */
export function ExportButton({ status, disabled }: { status: LeadStatus | null; disabled: boolean }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const router = useRouter();

  async function run() {
    setBusy(true);
    setFailed(false);
    try {
      const body = new FormData();
      if (status) body.set("status", status);
      const res = await fetch("/admin/leads/export", { method: "POST", body, credentials: "same-origin" });
      if (res.status === 401) {
        router.push("/admin/login?notice=timed-out");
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
    <div className="adm-export">
      <Button type="button" variant="outline" loading={busy} disabled={disabled || busy} onClick={run} aria-describedby="adm-export-hint">
        {!busy && <Download aria-hidden="true" />}
        {busy ? t.sending : t.button}
      </Button>
      <p id="adm-export-hint" className="adm-export-hint">
        {t.hint}
      </p>
      <p ref={alertRef} className="adm-alert" role="alert" tabIndex={-1} hidden={!failed}>
        {adminText.unavailable.body}
      </p>
    </div>
  );
}
