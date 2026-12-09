"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Leads / Audit log, with the current screen marked for screen readers. */
export function AdminNav({ label, leads, audit }: { label: string; leads: string; audit: string }) {
  const path = usePathname();
  const onAudit = path.startsWith("/admin/audit");
  return (
    <nav aria-label={label} className="adm-nav">
      <Link href="/admin" prefetch={false} aria-current={!onAudit ? "page" : undefined}>
        {leads}
      </Link>
      <Link href="/admin/audit" prefetch={false} aria-current={onAudit ? "page" : undefined}>
        {audit}
      </Link>
    </nav>
  );
}
