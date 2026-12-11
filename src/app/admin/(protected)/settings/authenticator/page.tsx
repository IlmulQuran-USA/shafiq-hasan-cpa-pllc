import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EnrolForm } from "@/components/admin/auth-forms";
import { Unavailable } from "@/components/admin/shell";
import { authCode } from "@/lib/admin/auth-errors";
import { requireStaffPage } from "@/lib/admin/guard";
import { qrSource } from "@/lib/admin/qr";
import { adminText } from "@/lib/admin/text";

export const metadata: Metadata = { title: adminText.settings.enrol.title };

const t = adminText;

/**
 * /admin/settings/authenticator: a staff member without an authenticator (signed in on the
 * password alone, which the firm's Optional rule allows) sets one up, as on the sign-in
 * page's first-time set-up. After the code, the session is aal2 and the page goes back to
 * Settings. The Auth trigger logs it (mfa_enrolled). Anyone who has one already is sent
 * back to Settings.
 */
export default async function AuthenticatorPage() {
  const { supabase, hasFactor } = await requireStaffPage();
  if (hasFactor) redirect("/admin/settings");

  const factors = await supabase.auth.mfa.listFactors();
  if (factors.error) {
    console.warn(`[admin] list-factors failed (${authCode(factors.error)})`);
    return <Unavailable retryHref="/admin/settings/authenticator" />;
  }
  // Any earlier unfinished set-up is removed, so only this page's QR code works.
  for (const f of factors.data.all.filter((f) => f.factor_type === "totp" && f.status !== "verified")) {
    await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const enrolled = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: t.enrol.issuer,
    friendlyName: `admin-${crypto.randomUUID().slice(0, 8)}`,
  });
  if (enrolled.error) {
    console.warn(`[admin] enrol failed (${authCode(enrolled.error)})`);
    return <Unavailable retryHref="/admin/settings/authenticator" />;
  }
  return (
    <>
      <p className="adm-back">
        <Link href="/admin/settings" prefetch={false}>
          {t.settings.enrol.back}
        </Link>
      </p>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-title">{t.settings.enrol.title}</h1>
          <p className="adm-intro">{t.settings.enrol.intro}</p>
        </div>
      </div>
      <section className="adm-panel adm-settings adm-settings-enrol">
        <EnrolForm
          factorId={enrolled.data.id}
          qr={qrSource(enrolled.data.totp.qr_code)}
          secret={enrolled.data.totp.secret}
          next="settings"
          signOutLink={false}
        />
      </section>
    </>
  );
}
