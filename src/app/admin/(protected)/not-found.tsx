import Link from "next/link";
import { adminText } from "@/lib/admin/text";

/**
 * An admin address that matches nothing, or a page this person may not open (the Audit
 * log for staff, N-D8): the same answer, so it says nothing about what exists.
 */
export default function AdminNotFound() {
  const t = adminText.not_found;
  return (
    <section className="adm-panel adm-empty" aria-labelledby="adm-nf-title">
      <h1 id="adm-nf-title" className="adm-title">
        {t.title}
      </h1>
      <p className="adm-intro">{t.body}</p>
      <p className="adm-aside">
        <Link href="/admin/leads" prefetch={false}>
          {t.back}
        </Link>
      </p>
    </section>
  );
}
