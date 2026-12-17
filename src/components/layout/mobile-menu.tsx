import { LogIn, Phone, X } from "lucide-react";
import type { GlobalContent } from "@/lib/content";
import { ContentText } from "@/components/preview/content-text";
import { buttonVariants } from "@/components/ui/button";
import { pageHref } from "@/lib/site/routes";
import { ExternalLink } from "./external-link";
import { NavLink } from "./nav-link";

/**
 * Full-screen menu for tablets and phones (≤1080px): a native popover opened by the
 * header's menu button. Every page is a large row; the service pages are listed
 * under Services, so no second tap is needed. Client Login is the last row: on phones
 * the top bar is hidden, and clients often reach the portal from a phone. Page scroll
 * is locked while open (CSS).
 */
export function MobileMenu({ site }: { site: GlobalContent }) {
  return (
    <div id="mobile-menu" popover="auto" className="menu-sheet motion-sheet">
      <div className="flex h-[calc(var(--header-h)+1px)] items-center justify-between border-b px-(--gutter)">
        <p className="font-heading text-h3 font-bold text-heading">
          <ContentText text={site.ui.menu_open} />
        </p>
        <button
          type="button"
          popoverTarget="mobile-menu"
          popoverTargetAction="hide"
          aria-label={site.ui.menu_close}
          className="icon-button"
        >
          <X aria-hidden="true" />
        </button>
      </div>
      <nav aria-label={site.ui.menu_open} className="px-(--gutter) pb-8">
        <ul>
          {site.nav.map((item) => (
            <li key={item.page} className="border-b">
              <NavLink href={pageHref(item.page)} matchPrefix={!!item.children?.length} className="menu-sheet-link">
                <ContentText text={item.label} />
              </NavLink>
              {item.children?.length ? (
                <ul className="pb-3">
                  {item.children.map((child) => (
                    <li key={child.page}>
                      <NavLink href={pageHref(child.page)} className="menu-sheet-sublink">
                        <ContentText text={child.label} />
                      </NavLink>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
          <li className="border-b">
            <ExternalLink href={site.links.client_portal} newTabNote={site.ui.new_tab} className="menu-sheet-link">
              <LogIn aria-hidden="true" focusable="false" className="menu-sheet-icon" />
              <ContentText text={site.ui.client_login} />
            </ExternalLink>
          </li>
        </ul>
        <div className="mt-8 flex flex-col gap-3">
          <NavLink href={pageHref(site.nav_button.page)} className={buttonVariants()}>
            <ContentText text={site.nav_button.label} />
          </NavLink>
          <a href={`tel:${site.business.phone_link}`} className={buttonVariants({ variant: "outline" })}>
            <Phone aria-hidden="true" />
            <ContentText text={site.ui.cta_call} />
          </a>
        </div>
      </nav>
    </div>
  );
}
