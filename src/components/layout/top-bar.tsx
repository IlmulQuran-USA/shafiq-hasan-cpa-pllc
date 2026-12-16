import { Mail, Phone } from "lucide-react";
import type { GlobalContent } from "@/lib/content";
import { ContentText } from "@/components/preview/content-text";
import { ExternalLink } from "./external-link";
import { SocialLinks } from "./social-links";

/** Desktop only (≥1081px): phone and email on the left; social links, Client Login and Admin Login on the right. */
export function TopBar({ site }: { site: GlobalContent }) {
  const b = site.business;
  return (
    <div className="top-bar on-dark">
      <div className="container-site flex h-full items-center justify-between gap-6">
        <ul className="flex items-center gap-6">
          <li>
            <a href={`tel:${b.phone_link}`} className="top-bar-link">
              <Phone aria-hidden="true" />
              <ContentText text={b.phone} />
            </a>
          </li>
          <li>
            <a href={`mailto:${b.email}`} className="top-bar-link">
              <Mail aria-hidden="true" />
              <ContentText text={b.email} />
            </a>
          </li>
        </ul>
        <div className="flex items-center gap-5">
          <SocialLinks site={site} linkClassName="top-bar-link" />
          <ExternalLink href={site.links.client_portal} newTabNote={site.ui.new_tab} className="top-bar-link">
            <ContentText text={site.ui.client_login} />
          </ExternalLink>
          <a href="/admin" rel="nofollow" className="top-bar-link">
            <ContentText text={site.ui.admin_login} />
          </a>
        </div>
      </div>
    </div>
  );
}
