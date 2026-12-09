import Link from "next/link";
import { SignOutButton } from "@/components/admin/auth-forms";
import { AdminNav } from "@/components/admin/nav";
import { requireStaffPage } from "@/lib/admin/guard";
import { adminText } from "@/lib/admin/text";

const t = adminText.header;

/**
 * The frame of every signed-in admin screen: firm name, Leads / Audit log, who is
 * signed in, Sign out. The guard runs here and again in each page (Next.js renders a
 * layout and its page side by side, so a layout check alone protects nothing).
 */
export default async function ProtectedLayout({ children }: LayoutProps<"/admin">) {
  const { supabase } = await requireStaffPage();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims?.email === "string" ? data.claims.email : null;
  return (
    <>
      <a href="#main" className="adm-skip">
        {t.skip}
      </a>
      <header className="adm-header">
        <div className="adm-header-inner">
          <Link href="/admin" className="adm-brand" prefetch={false}>
            {adminText.meta.firm}
            <span>{adminText.meta.area}</span>
          </Link>
          <AdminNav label={t.nav} leads={t.leads} audit={t.audit} />
          <div className="adm-account">
            {email && (
              <p className="adm-who">
                <span className="adm-who-label">{t.signed_in_as}</span> <span className="adm-who-email">{email}</span>
              </p>
            )}
            <SignOutButton>{t.sign_out}</SignOutButton>
          </div>
        </div>
      </header>
      <main id="main" className="adm-main" tabIndex={-1}>
        {children}
      </main>
    </>
  );
}
