import { ChevronDown, Clock, Mail, Map as MapIcon, MapPin, Navigation, Phone, Printer } from "lucide-react";
import type { ReactNode } from "react";
import type { GlobalContent } from "@/lib/content";
import { ExternalLink } from "@/components/layout/external-link";
import { ContentText } from "@/components/preview/content-text";

/**
 * The firm's contact details beside the full lead form (/contact): address, phone,
 * fax, email, hours and "Get directions", all from `site.json` → `business`, each a
 * row with its icon ("Get directions" is the last row of the list). Under them an
 * optional map (owner decision, 2026-12-08), see `MapDisclosure`.
 */
export function ContactDetails({ site, headingId }: { site: GlobalContent; headingId: string }) {
  const b = site.business;
  const ui = site.ui;
  return (
    <aside aria-labelledby={headingId} className="contact-details reveal">
      <h3 id={headingId} className="contact-details-title">
        <ContentText text={ui.footer_contact} />
      </h3>
      <address className="contact-details-list">
        <Row icon={<MapPin />}>
          <span>
            <ContentText text={b.name} />
            <br />
            <ContentText text={b.street} />
            <br />
            <ContentText text={`${b.city}, ${b.state} ${b.zip}`} />
          </span>
        </Row>
        <Row icon={<Phone />} label={ui.label_phone}>
          <a href={`tel:${b.phone_link}`} className="contact-details-link">
            <ContentText text={b.phone} />
          </a>
        </Row>
        <Row icon={<Printer />} label={ui.label_fax}>
          <ContentText text={b.fax} />
        </Row>
        <Row icon={<Mail />} label={ui.label_email}>
          <a href={`mailto:${b.email}`} className="contact-details-link">
            <ContentText text={b.email} />
          </a>
        </Row>
        <Row icon={<Clock />} label={ui.label_hours}>
          <ContentText text={b.hours} />
        </Row>
        <Row icon={<Navigation />} center>
          <ExternalLink href={b.map_link} newTabNote={ui.new_tab} className="contact-details-link">
            <ContentText text={ui.directions} />
          </ExternalLink>
        </Row>
      </address>
      {site.mapEmbedUrl && (
        <MapDisclosure url={site.mapEmbedUrl} summary={ui.map_show} frameTitle={ui.map_frame_title} />
      )}
    </aside>
  );
}

function Row({
  icon,
  label,
  center,
  children,
}: {
  icon: ReactNode;
  label?: string;
  /** A row that is one link: the icon is centered on it (the link is a 44px tap target on phones). */
  center?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={center ? "contact-details-row contact-details-row-center" : "contact-details-row"}>
      <span aria-hidden="true" className="contact-details-icon">
        {icon}
      </span>
      <div>
        {label && (
          <span className="contact-details-label">
            <ContentText text={label} />
          </span>
        )}
        {children}
      </div>
    </div>
  );
}

/**
 * The office map, closed until the visitor asks for it: a native <details> (no
 * JavaScript) holding a Google Maps iframe with `loading="lazy"`. A lazy frame inside
 * a closed <details> is not rendered, so the browser fetches nothing from the map
 * host until the visitor opens it (proved per browser in tests/e2e/contact.spec.ts).
 * The frame's box has a fixed height, so opening it never shifts what follows.
 * Only rendered when `links.map_embed_url` is a real address.
 */
export function MapDisclosure({ url, summary, frameTitle }: { url: string; summary: string; frameTitle: string }) {
  return (
    <details className="map-details details-motion">
      <summary className="map-summary">
        <MapIcon aria-hidden="true" focusable="false" />
        <span>
          <ContentText text={summary} />
        </span>
        <ChevronDown aria-hidden="true" focusable="false" className="details-chevron map-chevron" />
      </summary>
      <div className="map-frame">
        <iframe src={url} title={frameTitle} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
      </div>
    </details>
  );
}
