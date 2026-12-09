import type { Metadata } from "next";
import { CodeForm, EnrolForm, ForgotForm, SignInForm } from "@/components/admin/auth-forms";
import { SignInShell, Unavailable } from "@/components/admin/shell";
import { authCode } from "@/lib/admin/auth-errors";
import { adminEnv, AdminNotConfigured } from "@/lib/admin/env";
import { adminText } from "@/lib/admin/text";
import { adminSupabase } from "@/lib/supabase/admin-server";

export const metadata: Metadata = { title: adminText.sign_in.title };

const t = adminText;

/**
 * supabase-js hands the QR code over as "data:image/svg+xml;utf-8," followed by raw SVG.
 * Raw SVG in a data URL breaks at characters such as "#", so it is encoded here.
 */
function qrSource(qr: string) {
  const svg = qr.replace(/^data:image\/svg\+xml;utf-8,/, "");
  return svg.startsWith("<") ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : qr;
}

/**
 * /admin/login: one address, the step follows the session (docs/04-ARCHITECTURE.md):
 * - no session: email + password (or "forgot password");
 * - password passed, no authenticator yet: first-time set-up (QR code + key);
 * - password passed, authenticator set up: the 6-digit code.
 * A staff member with a full session never sees this page (the proxy sends them on).
 */
export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  const params = await searchParams;
  const notices = t.sign_in.notices as Record<string, string>;
  const notice = typeof params.notice === "string" ? (notices[params.notice] ?? null) : null;
  const next = params.next === "set-password" ? "set-password" : null;
  const siteKey = adminEnv().turnstileSiteKey;

  let supabase;
  try {
    supabase = await adminSupabase();
  } catch (err) {
    if (err instanceof AdminNotConfigured) return <Unavailable retryHref="/admin/login" />;
    throw err;
  }
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims?.sub || claims.aal === "aal2") {
    if (params.view === "forgot") {
      return (
        <SignInShell title={t.forgot.title} intro={t.forgot.intro}>
          <ForgotForm siteKey={siteKey} />
        </SignInShell>
      );
    }
    return (
      <SignInShell title={t.sign_in.title} intro={t.sign_in.intro} notice={notice}>
        <SignInForm siteKey={siteKey} />
      </SignInShell>
    );
  }

  const factors = await supabase.auth.mfa.listFactors();
  if (factors.error) {
    console.warn(`[admin] list-factors failed (${authCode(factors.error)})`);
    return <Unavailable retryHref="/admin/login" />;
  }
  if (factors.data.totp.length > 0) {
    return (
      <SignInShell title={t.code.title} intro={t.code.intro} notice={notice}>
        <CodeForm next={next} />
      </SignInShell>
    );
  }

  // First-time set-up. Any earlier unfinished set-up is removed, so only the QR code
  // on this screen works (the screen says so).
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
    return <Unavailable retryHref="/admin/login" />;
  }
  return (
    <SignInShell title={t.enrol.title} intro={t.enrol.intro} notice={notice}>
      <EnrolForm factorId={enrolled.data.id} qr={qrSource(enrolled.data.totp.qr_code)} secret={enrolled.data.totp.secret} next={next} />
    </SignInShell>
  );
}
