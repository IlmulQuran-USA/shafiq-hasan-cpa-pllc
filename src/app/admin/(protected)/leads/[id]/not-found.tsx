import Link from "next/link";
import { adminText } from "@/lib/admin/text";

/** A lead address that matches nothing (or a deleted lead). */
export default function LeadNotFound() {
  const t = adminText.lead;
  return (
    <section className="adm-panel adm-empty" aria-labelledby="adm-nf-title">
      <h1 id="adm-nf-title" className="adm-title">
        {t.not_found_title}
      </h1>
      <p className="adm-intro">{t.not_found_body}</p>
      <p className="adm-aside">
        <Link href="/admin/leads" prefetch={false}>
          {t.back}
        </Link>
      </p>
    </section>
  );
}
