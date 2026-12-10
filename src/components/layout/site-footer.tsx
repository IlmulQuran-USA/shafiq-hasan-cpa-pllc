import Image from "next/image";
import type { ReactNode } from "react";
import type { GlobalContent } from "@/lib/content";
import { ContentText } from "@/components/preview/content-text";
import { pageHref } from "@/lib/site/routes";
import { ExternalLink } from "./external-link";
import { NavLink } from "./nav-link";
import { SocialLinks } from "./social-links";

/* The firm's logo for dark backgrounds, 1567×403 (its transparent margin trimmed, nothing else changed). */
const WHITE_LOGO = "/images/brand/shafiq-hasan-cpa-logo-white.png";

/** Dark footer: firm, services, quick links, contact; then copyright and social links. */
export function SiteFooter({ site }: { site: GlobalContent }) {
  const b = site.business;
  const ui = site.ui;
  const services = site.nav.find((item) => item.children?.length)?.children ?? [];
  return (
    <footer className="site-footer on-dark">
      <div className="container-site grid gap-10 py-14 tablet:grid-cols-2 desktop:grid-cols-4">
        <div className="flex flex-col gap-3">
          {/* DESIGN.md §2: the firm's white logo on --bg-dark; below the first screen, so lazy. */}
          <NavLink href="/" className="footer-logo">
            <Image
              src={WHITE_LOGO}
              alt={b.name}
              width={156}
              height={40}
              loading="lazy"
              sizes="(min-width: 761px) 156px, 125px"
            />
          </NavLink>
          <p>
            <ContentText text={site.footer.about} />
          </p>
          <p>
            <ContentText text={b.license_line} />
          </p>
          {b.credentials.length > 0 && (
            <ul className="flex flex-col gap-1">
              {b.credentials.map((c) => (
                <li key={c}>
                  <ContentText text={c} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <FooterColumn id="footer-services" title={ui.footer_services}>
          {services.map((s) => (
            <li key={s.page}>
              <NavLink href={pageHref(s.page)} className="footer-link">
                <ContentText text={s.label} />
              </NavLink>
            </li>
          ))}
        </FooterColumn>

        <FooterColumn id="footer-links" title={ui.footer_quick_links}>
          {site.footer.quick_links.map((l) => (
            <li key={l.page}>
              <NavLink href={pageHref(l.page)} className="footer-link">
                <ContentText text={l.label} />
              </NavLink>
            </li>
          ))}
          <li>
            <ExternalLink href={site.links.client_portal} newTabNote={ui.new_tab} className="footer-link">
              <ContentText text={ui.client_login} />
            </ExternalLink>
          </li>
        </FooterColumn>

        <div>
          <h2 className="footer-heading">
            <ContentText text={ui.footer_contact} />
          </h2>
          <address className="flex flex-col gap-2 not-italic">
            <span>
              <ContentText text={b.street} />
              <br />
              <ContentText text={`${b.city}, ${b.state} ${b.zip}`} />
            </span>
            <span>
              <ContentText text={ui.label_phone} />:{" "}
              <a href={`tel:${b.phone_link}`} className="footer-link">
                <ContentText text={b.phone} />
              </a>
            </span>
            <span>
              <ContentText text={ui.label_fax} />: <ContentText text={b.fax} />
            </span>
            <span>
              <ContentText text={ui.label_email} />:{" "}
              <a href={`mailto:${b.email}`} className="footer-link">
                <ContentText text={b.email} />
              </a>
            </span>
            <span>
              <ContentText text={ui.label_hours} />: <ContentText text={b.hours} />
            </span>
            <span>
              <ExternalLink href={b.map_link} newTabNote={ui.new_tab} className="footer-link">
                <ContentText text={ui.directions} />
              </ExternalLink>
            </span>
          </address>
        </div>
      </div>

      <div className="border-t border-inverse-hover">
        <div className="container-site flex flex-col gap-3 py-6 text-small tablet:flex-row tablet:items-center tablet:justify-between">
          <p>
            <ContentText text={ui.copyright} />
          </p>
          <SocialLinks site={site} linkClassName="footer-link" />
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <nav aria-labelledby={id}>
      <h2 id={id} className="footer-heading">
        <ContentText text={title} />
      </h2>
      <ul className="flex flex-col gap-1">{children}</ul>
    </nav>
  );
}
