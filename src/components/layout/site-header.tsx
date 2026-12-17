import { Menu, Search } from "lucide-react";
import type { GlobalContent } from "@/lib/content";
import { ContentText } from "@/components/preview/content-text";
import { buttonVariants } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { pageHref } from "@/lib/site/routes";
import { DesktopNav } from "./desktop-nav";
import { NavLink } from "./nav-link";

/**
 * Sticky header: 80px from the tablet breakpoint, 64px on phones (its inner height; a 1px
 * border under it). Desktop: logo, menu, search, Free Consultation. Tablet: logo,
 * search, Free Consultation, menu button. Phone: logo, search, menu button (Free
 * Consultation is in the bottom bar). Its shadow fades in once the page scrolls (CSS).
 */
export function SiteHeader({ site }: { site: GlobalContent }) {
  return (
    <header className="site-header">
      <div className="container-site flex h-full items-center justify-between gap-4">
        <Logo />
        <div className="flex items-center gap-2 desktop:gap-6">
          <DesktopNav site={site} label={site.ui.menu_open} />
          <button
            type="button"
            popoverTarget="site-search"
            aria-label={site.ui.search_open}
            className="icon-button"
          >
            <Search aria-hidden="true" />
          </button>
          <NavLink
            href={pageHref(site.nav_button.page)}
            className={buttonVariants({ className: "hidden tablet:inline-flex" })}
          >
            <ContentText text={site.nav_button.label} />
          </NavLink>
          <button
            type="button"
            popoverTarget="mobile-menu"
            aria-label={site.ui.menu_open}
            className="icon-button desktop:hidden"
          >
            <Menu aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
