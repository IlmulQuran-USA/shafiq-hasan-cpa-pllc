import { Mail, Phone } from "lucide-react";
import type { GlobalContent } from "@/lib/content";
import { ContentText } from "@/components/preview/content-text";
import { buttonVariants } from "@/components/ui/button";
import { pageHref } from "@/lib/site/routes";
import { NavLink } from "./nav-link";

/** Phones only (≤760px): fixed at the bottom. Call · Email · Free Consult. */
export function MobileBottomBar({ site }: { site: GlobalContent }) {
  return (
    <nav aria-label={site.ui.footer_contact} className="bottom-bar">
      <a href={`tel:${site.business.phone_link}`} className="bottom-bar-link">
        <Phone aria-hidden="true" />
        <ContentText text={site.ui.bar_call} />
      </a>
      <a href={`mailto:${site.business.email}`} className="bottom-bar-link">
        <Mail aria-hidden="true" />
        <ContentText text={site.ui.bar_email} />
      </a>
      <NavLink href={pageHref(site.nav_button.page)} className={buttonVariants({ className: "bottom-bar-cta" })}>
        <ContentText text={site.ui.bar_consult} />
      </NavLink>
    </nav>
  );
}
