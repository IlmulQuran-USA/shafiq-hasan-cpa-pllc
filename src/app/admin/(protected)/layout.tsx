import { getImageProps } from "next/image";
import Link from "next/link";
import { SignOutButton } from "@/components/admin/auth-forms";
import { ActivityIcon, AuditIcon, LeadsIcon, SignOutIcon } from "@/components/admin/icons";
import { MenuDrawer } from "@/components/admin/menu-drawer";
import { AdminNav, type NavItem } from "@/components/admin/nav";
import { fill } from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import { adminText, firmName } from "@/lib/admin/text";

const t = adminText.header;

/*
 * The firm's colour logo (DESIGN.md §2), 40px tall. Through the image optimizer, but
 * drawn as a plain <img>: next/image's <Image> adds an inline style attribute, which the
 * admin's nonce CSP (no 'unsafe-inline') would block.
 */
const { props: logoProps } = getImageProps({
  src: "/images/brand/shafiq-hasan-cpa-logo.png",
  alt: firmName,
  width: 152,
  height: 40,
});
const logo = { ...logoProps, style: undefined };

function Brand() {
  return (
    <Link href="/admin" prefetch={false} className="adm-logo" aria-label={fill(t.home, { firm: firmName })}>
      {/* eslint-disable-next-line @next/next/no-img-element -- the optimizer's own props, without the inline style (above) */}
      <img {...logo} alt="" />
    </Link>
  );
}

/**
 * The frame of every signed-in admin screen (docs/admin-v2-plan.md I, "Shell"):
 * - from 1081px a fixed menu on the left, 240px, with icons and text;
 * - 761–1080px the same menu with icons only (the text shows on hover and focus, and
 *   stays the link's accessible name);
 * - phones: a top bar with the logo and a menu button that opens a drawer.
 * Below the items: the person's name and role, and Sign out. Owner-only items are not
 * rendered for staff. The guard runs here and again in each page (Next.js renders a
 * layout and its page side by side, so a layout check alone protects nothing).
 */
export default async function ProtectedLayout({ children }: LayoutProps<"/admin">) {
  const { role, name } = await requireStaffPage();
  const items: NavItem[] = [
    { href: "/admin/leads", label: t.leads, icon: <LeadsIcon /> },
    { href: "/admin/activity", label: t.activity, icon: <ActivityIcon /> },
    ...(role === "owner" ? [{ href: "/admin/audit", label: t.audit, icon: <AuditIcon /> }] : []),
  ];
  const menu = (
    <>
      <AdminNav label={t.nav} items={items} />
      <div className="adm-account">
        <p className="adm-who">
          <span className="adm-who-name">{name}</span>
          <span className="adm-who-role">{t.roles[role]}</span>
        </p>
        <SignOutButton>
          <SignOutIcon />
          <span className="adm-menu-label">{t.sign_out}</span>
        </SignOutButton>
      </div>
    </>
  );
  return (
    <>
      <a href="#main" className="adm-skip">
        {t.skip}
      </a>
      <div className="adm-shell">
        <header className="adm-topbar">
          <MenuDrawer label={t.menu} openLabel={t.menu_open} closeLabel={t.menu_close}>
            <Brand />
            {menu}
          </MenuDrawer>
          <Brand />
        </header>
        <aside className="adm-sidebar">
          <Brand />
          {menu}
        </aside>
        <main id="main" className="adm-main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </>
  );
}
