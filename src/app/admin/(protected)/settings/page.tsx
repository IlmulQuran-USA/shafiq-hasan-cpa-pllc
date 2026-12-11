import type { Metadata } from "next";
import Link from "next/link";
import { AuthenticatorOffForm, PasswordForm, PolicyForm } from "@/components/admin/settings-forms";
import { buttonVariants } from "@/components/ui/button";
import { fill } from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import { adminText } from "@/lib/admin/text";

export const metadata: Metadata = { title: adminText.settings.title };

const t = adminText.settings;
const DONE = ["password", "mfa_off", "mfa_on", "policy"] as const;
type Done = (typeof DONE)[number];

/**
 * /admin/settings (docs/admin-v2-plan.md C10, E2, I; checklist 7.1 to 7.5), for everyone:
 * - My account: the authenticator's state (on or off) and, for staff while the firm's rule
 *   is Optional, turning it off (with a current code) or on (the set-up page); the password
 *   (a current code, then the new one twice).
 * - The firm's sign-in rule, for owners only: the rule, the FTC Safeguards Rule warning, a
 *   required tick box, and a fresh code. Staff do not get this part at all (N-D8).
 */
export default async function SettingsPage({ searchParams }: PageProps<"/admin/settings">) {
  const { role, hasFactor, policy, codeAt } = await requireStaffPage();
  const params = await searchParams;
  const done = DONE.includes(params.done as Done) ? (params.done as Done) : null;
  const owner = role === "owner";
  const canTurnOff = !owner && policy === "optional" && hasFactor;
  const canTurnOn = !hasFactor;

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-title">{t.title}</h1>
          <p className="adm-intro">{t.intro}</p>
        </div>
      </div>
      {done && (
        <p className="adm-done" role="status">
          {t.done[done]}
        </p>
      )}

      <section className="adm-panel adm-settings" aria-labelledby="adm-account">
        <h2 id="adm-account" className="adm-h2">
          {t.account}
        </h2>

        <h3 className="adm-h3">{t.authenticator.title}</h3>
        <p className="adm-settings-state">{hasFactor ? t.authenticator.on : t.authenticator.off}</p>
        {owner && <p className="adm-settings-note">{t.authenticator.owner_always}</p>}
        {!owner && policy === "required" && <p className="adm-settings-note">{t.authenticator.required_note}</p>}
        {canTurnOff && <AuthenticatorOffForm />}
        {canTurnOn && (
          <div className="adm-settings-on">
            <p>{t.authenticator.turn_on_hint}</p>
            <Link
              href="/admin/settings/authenticator"
              prefetch={false}
              className={buttonVariants({ variant: "outline" })}
            >
              {t.authenticator.turn_on}
            </Link>
          </div>
        )}

        <h3 className="adm-h3 adm-settings-gap">{t.password.title}</h3>
        {hasFactor ? (
          <>
            <p>{t.password.intro}</p>
            <PasswordForm />
          </>
        ) : (
          <p>{t.password.no_factor}</p>
        )}
      </section>

      {owner && (
        <section className="adm-panel adm-settings" aria-labelledby="adm-firm">
          <h2 id="adm-firm" className="adm-h2">
            {t.firm.title}
          </h2>
          <p>{t.firm.intro}</p>
          <p className="adm-settings-state">{fill(t.firm.current, { rule: t.firm.rules[policy] })}</p>
          <PolicyForm policy={policy} codeAt={codeAt} />
        </section>
      )}
    </>
  );
}
