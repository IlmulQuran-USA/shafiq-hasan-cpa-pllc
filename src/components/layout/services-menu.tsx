import { ChevronDown } from "lucide-react";
import type { GlobalContent } from "@/lib/content";
import { ContentText } from "@/components/preview/content-text";
import { pageHref } from "@/lib/site/routes";
import { NavLink } from "./nav-link";

type NavItem = GlobalContent["nav"][number];

/**
 * "Services" stays a link to /services; the chevron button next to it opens the
 * service pages in a native popover (click, tap or keyboard; Escape and an outside
 * click close it). Positioned under the button with CSS anchor positioning; where
 * that is missing it opens as a centered panel (globals.css, .services-panel).
 */
export function ServicesMenu({ item, toggleLabel }: { item: NavItem; toggleLabel: string }) {
  const href = pageHref(item.page);
  return (
    <li className="services-item flex items-center">
      <NavLink href={href} matchPrefix className="menu-line nav-link">
        <ContentText text={item.label} />
      </NavLink>
      <button
        type="button"
        popoverTarget="services-menu"
        aria-label={toggleLabel}
        className="services-toggle"
      >
        <ChevronDown aria-hidden="true" />
      </button>
      <div id="services-menu" popover="auto" className="services-panel motion-dropdown">
        <ul>
          {item.children?.map((child) => (
            <li key={child.page}>
              <NavLink href={pageHref(child.page)} className="services-panel-link">
                <ContentText text={child.label} />
              </NavLink>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}
