"use client";

import { adminText } from "@/lib/admin/text";

/**
 * Supabase did not answer (paused project, network, an unexpected database error):
 * no lead data, a plain message and a way to try again. The error's details stay in
 * the server log; nothing about them is shown here.
 */
export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  const t = adminText.unavailable;
  return (
    <section className="adm-panel adm-empty" aria-labelledby="adm-error-title">
      <h1 id="adm-error-title" className="adm-title">
        {t.title}
      </h1>
      <p className="adm-intro">{t.body}</p>
      <button type="button" className="btn btn-outline adm-retry" onClick={() => reset()}>
        {t.retry}
      </button>
    </section>
  );
}
