import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmForm } from "@/components/admin/auth-forms";
import { SignInShell } from "@/components/admin/shell";
import { adminText } from "@/lib/admin/text";

export const metadata: Metadata = { title: adminText.confirm.invite.title };

const t = adminText.confirm;

/**
 * /admin/auth/confirm?token_hash=…&type=invite|recovery: the link in the invitation
 * and reset emails. Opening it (GET) only shows this page; nothing is checked or used
 * up, so a mail scanner that opens the link first does no harm. The button's POST
 * (POST /admin/session/confirm, confirmLinkStep) uses the token.
 */
export default async function ConfirmPage({ searchParams }: PageProps<"/admin/auth/confirm">) {
  const params = await searchParams;
  const tokenHash = typeof params.token_hash === "string" ? params.token_hash : "";
  const type = params.type === "invite" || params.type === "recovery" ? params.type : null;
  if (!tokenHash || !type) {
    return (
      <SignInShell title={t.recovery.title} intro={t.errors.invalid}>
        <p className="adm-aside">
          <Link href="/admin/login" prefetch={false}>
            {t.back}
          </Link>
        </p>
      </SignInShell>
    );
  }
  return (
    <SignInShell title={t[type].title} intro={t[type].intro}>
      <ConfirmForm tokenHash={tokenHash} type={type} />
    </SignInShell>
  );
}
