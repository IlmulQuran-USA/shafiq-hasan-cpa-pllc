import type { Metadata } from "next";
import Link from "next/link";
import { AuthenticatorOffForm, PasswordForm, PolicyForm } from "@/components/admin/settings-forms";
import { AddTemplateForm, ChangeTemplateForms } from "@/components/admin/template-forms";
import { buttonVariants } from "@/components/ui/button";
import { fill } from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import { readTemplates, TEMPLATES_MAX } from "@/lib/admin/templates";
import { adminText } from "@/lib/admin/text";

export const metadata: Metadata = { title: adminText.settings.title };

const t = adminText.settings;
const tt = t.templates;
const DONE = [
  "password",
  "mfa_off",
  "mfa_on",
  "policy",
  "template_added",
  "template_changed",
  "template_removed",
] as const;
type Done = (typeof DONE)[number];

/**
 * /admin/settings (docs/admin-v2-plan.md C10, E2, I; checklist 7.1 to 7.5), for everyone:
 * - My account: the authenticator's state (on or off) and, for staff while the firm's rule
 *   is Optional, turning it off (with a current code) or on (the set-up page); the password
 *   (a current code, then the new one twice).
 * - The firm's sign-in rule, for owners only: the rule, the FTC Safeguards Rule warning, a
 *   required tick box, and a fresh code. Staff do not get this part at all (N-D8).
 * - Note templates, for owners only (P2): the list, each one to change or remove, and a
 *   new one. Staff use the list on a lead's page; they do not see this part.
 */
export default async function SettingsPage({ searchParams }: PageProps<"/admin/settings">) {
  const { supabase, role, hasFactor, policy, codeAt } = await requireStaffPage();
  const params = await searchParams;
  const done = DONE.includes(params.done as Done) ? (params.done as Done) : null;
  const owner = role === "owner";
  const canTurnOff = !owner && policy === "optional" && hasFactor;
  const canTurnOn = !hasFactor;
  // Read only for an owner; a failed read shows one line, the rest of the page stays.
  const templates = owner ? readTemplates((await supabase.rpc("settings_note_templates")).data) : null;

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

      {owner && (
        <section className="adm-panel adm-settings" aria-labelledby="adm-templates">
          <h2 id="adm-templates" className="adm-h2">
            {tt.title}
          </h2>
          <p>{tt.intro}</p>
          <p className="adm-settings-state">{tt.no_client}</p>
          {templates === null ? (
            <p className="adm-alert" role="alert">
              {tt.errors.unavailable}
            </p>
          ) : (
            <>
              <p className="adm-settings-note">{fill(tt.count, { n: templates.length, max: TEMPLATES_MAX })}</p>
              {templates.length === 0 ? (
                <p className="adm-none">{tt.empty}</p>
              ) : (
                <ul className="adm-templates">
                  {templates.map((tpl) => (
                    <li key={tpl.id} className="adm-template">
                      <h3 className="adm-h3">{tpl.title}</h3>
                      <p className="adm-template-body">{tpl.body}</p>
                      <details className="adm-more adm-template-edit">
                        <summary>{tt.edit}</summary>
                        <ChangeTemplateForms template={tpl} />
                      </details>
                    </li>
                  ))}
                </ul>
              )}
              <h3 className="adm-h3 adm-settings-gap">{tt.add_title}</h3>
              {templates.length >= TEMPLATES_MAX ? <p>{tt.full}</p> : <AddTemplateForm />}
            </>
          )}
        </section>
      )}
    </>
  );
}
