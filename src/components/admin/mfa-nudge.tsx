"use client";

import Link from "next/link";
import { useState } from "react";
import { remindLaterAction } from "@/actions/settings";
import { adminText } from "@/lib/admin/text";

/*
 * L11 (docs/admin-v2-plan.md): a staff member signed in without an authenticator (the
 * firm's rule is Optional) sees this reminder at the top of each admin page, so Optional
 * does not quietly become "nobody uses one". "Remind me next week" hides it at once and
 * asks the server for a 7-day cookie of the admin only (path /admin; nothing on the
 * public site). It is a form, so it works before the page's JavaScript has loaded too.
 */

const t = adminText.nudge;

export function MfaNudge() {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <div className="adm-nudge" role="note">
      <p>{t.text}</p>
      <div className="adm-nudge-actions">
        <Link href="/admin/settings/authenticator" prefetch={false} className="adm-nudge-link">
          {t.action}
        </Link>
        <form action={remindLaterAction} onSubmit={() => setHidden(true)}>
          <button type="submit" className="adm-link-button">
            {t.later}
          </button>
        </form>
      </div>
    </div>
  );
}
