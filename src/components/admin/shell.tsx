import type { ReactNode } from "react";
import { AdminLogoLink } from "@/components/admin/logo";
import { adminText } from "@/lib/admin/text";

/** The card around every sign-in screen: the firm's logo, title, intro, notice, form. */
export function SignInShell({
  title,
  intro,
  notice,
  children,
}: {
  title: string;
  intro?: string;
  notice?: string | null;
  children: ReactNode;
}) {
  return (
    <main id="main" className="adm-signin">
      <div className="adm-card">
        <div className="adm-firm">
          <AdminLogoLink />
          <span className="adm-area">{adminText.meta.area}</span>
        </div>
        <h1 className="adm-title">{title}</h1>
        {intro && <p className="adm-intro">{intro}</p>}
        {notice && (
          <p className="adm-notice" role="status">
            {notice}
          </p>
        )}
        {children}
      </div>
    </main>
  );
}

/** The database or Auth did not answer: no data, a way to try again. */
export function Unavailable({ retryHref }: { retryHref: string }) {
  const t = adminText.unavailable;
  return (
    <SignInShell title={t.title} intro={t.body}>
      <p className="adm-aside">
        {/* A full page load on purpose: the retry must run the proxy and the guard again
            with fresh cookies, not reuse a client-side copy of this error. */}
        <a href={retryHref}>{t.retry}</a>
      </p>
    </SignInShell>
  );
}
