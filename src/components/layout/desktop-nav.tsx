import type { GlobalContent } from "@/lib/content";
import { ContentText } from "@/components/preview/content-text";
import { pageHref } from "@/lib/site/routes";
import { NavLink } from "./nav-link";
import { ServicesMenu } from "./services-menu";

/** Main menu, desktop only (≥1081px). Below that the menu button opens MobileMenu. */
export function DesktopNav({ site, label }: { site: GlobalContent; label: string }) {
  return (
    <nav aria-label={label} className="desktop-nav">
      <ul className="flex items-center gap-6">
        {site.nav.map((item) =>
          item.children?.length ? (
            <ServicesMenu key={item.page} item={item} toggleLabel={site.ui.services_toggle} />
          ) : (
            <li key={item.page}>
              <NavLink href={pageHref(item.page)} className="menu-line nav-link">
                <ContentText text={item.label} />
              </NavLink>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}
