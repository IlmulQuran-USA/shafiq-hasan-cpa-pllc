import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SetPasswordForm } from "@/components/admin/auth-forms";
import { SignInShell, Unavailable } from "@/components/admin/shell";
import { AdminNotConfigured } from "@/lib/admin/env";
import { adminText } from "@/lib/admin/text";
import { adminSupabase } from "@/lib/supabase/admin-server";

export const metadata: Metadata = { title: adminText.set_password.title };

const t = adminText.set_password;

/**
 * /admin/set-password: after an invitation or a reset link (a fresh password-level
 * session). Someone who already has an authenticator passes it first.
 */
export default async function SetPasswordPage() {
  let supabase;
  try {
    supabase = await adminSupabase();
  } catch (err) {
    if (err instanceof AdminNotConfigured) return <Unavailable retryHref="/admin/set-password" />;
    throw err;
  }
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/admin/login?notice=link-expired");
  if (claims.aal !== "aal2") {
    const factors = await supabase.auth.mfa.listFactors();
    if (factors.error) return <Unavailable retryHref="/admin/set-password" />;
    if (factors.data.totp.length > 0) redirect("/admin/login?next=set-password");
  }
  return (
    <SignInShell title={t.title} intro={t.intro}>
      <SetPasswordForm />
    </SignInShell>
  );
}
