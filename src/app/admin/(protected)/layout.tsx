import { cookies } from "next/headers";
import { SignOutButton } from "@/components/admin/auth-forms";
import {
  ActivityIcon,
  AuditIcon,
  DashboardIcon,
  LeadsIcon,
  SettingsIcon,
  SignOutIcon,
  TeamIcon,
  VisitorsIcon,
} from "@/components/admin/icons";
import { IdleGuard } from "@/components/admin/idle-guard";
import { AdminLogoLink } from "@/components/admin/logo";
import { MenuDrawer } from "@/components/admin/menu-drawer";
import { MfaNudge } from "@/components/admin/mfa-nudge";
import { AdminNav, type NavItem } from "@/components/admin/nav";
import { requireStaffPage } from "@/lib/admin/guard";
import { NUDGE_COOKIE } from "@/lib/admin/nudge";
import { adminText } from "@/lib/admin/text";

const t = adminText.header;

/**
 * The frame of every signed-in admin screen (docs/admin-v2-plan.md I, "Shell"):
 * - from 1081px a fixed menu on the left, 240px, with icons and text;
 * - 761–1080px the same menu with icons only (the text shows on hover and focus, and
 *   stays the link's accessible name);
 * - phones: a top bar with the logo and a menu button that opens a drawer.
 * Below the items: the person's name, email (from the verified token the guard reads) and
 * role, and Sign out. Owner-only items are not
 * rendered for staff. The guard runs here and again in each page (Next.js renders a
 * layout and its page side by side, so a layout check alone protects nothing).
 * Stage 5: Team (owners) and Settings (everyone); the idle sign-out (L3); and, for staff
 * signed in without an authenticator under the Optional rule, the reminder (L11).
 * Stage 6: Visitors (everyone, F). Stage 7: the Dashboard (everyone, F), first.
 */
export default async function ProtectedLayout({ children }: LayoutProps<"/admin">) {
  const { role, name, email, hasFactor } = await requireStaffPage();
  const owner = role === "owner";
  const items: NavItem[] = [
    { href: "/admin", label: t.dashboard, icon: <DashboardIcon /> },
    { href: "/admin/leads", label: t.leads, icon: <LeadsIcon /> },
    { href: "/admin/visitors", label: t.visitors, icon: <VisitorsIcon /> },
    { href: "/admin/activity", label: t.activity, icon: <ActivityIcon /> },
    ...(owner ? [{ href: "/admin/audit", label: t.audit, icon: <AuditIcon /> }] : []),
    ...(owner ? [{ href: "/admin/team", label: t.team, icon: <TeamIcon /> }] : []),
    { href: "/admin/settings", label: t.settings, icon: <SettingsIcon /> },
  ];
  // Only someone the rule let in without an authenticator (staff, Optional) gets here without one.
  const nudge = !hasFactor && !(await cookies()).has(NUDGE_COOKIE);
  const menu = (
    <>
      <AdminNav label={t.nav} items={items} />
      <div className="adm-account">
        <p className="adm-who">
          {/* One line each in the full menu; one too long even at its widest ends in "…",
              its full text still read out and shown on hover (title). */}
          <span className="adm-who-name" title={name}>
            {name}
          </span>
          {email && (
            <span className="adm-who-email" title={email}>
              {email}
            </span>
          )}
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
            <AdminLogoLink />
            {menu}
          </MenuDrawer>
          <AdminLogoLink />
        </header>
        <aside className="adm-sidebar">
          <AdminLogoLink />
          {menu}
        </aside>
        <main id="main" className="adm-main" tabIndex={-1}>
          {nudge && <MfaNudge />}
          {children}
        </main>
      </div>
      <IdleGuard />
    </>
  );
}
