import { Phone } from "lucide-react";
import type { GlobalContent } from "@/lib/content";
import { ContentText } from "@/components/preview/content-text";
import { buttonVariants } from "@/components/ui/button";
import { pageHref } from "@/lib/site/routes";
import { NavLink } from "./nav-link";

/**
 * Dark call-to-action band above the footer. Each page renders it at the end of its
 * content unless its JSON says "no_cta": true (the JSON decides, not the folder).
 * `headingId` is unique per page (PageSections), because earlier pages stay in the
 * document, hidden, after a client-side navigation.
 */
export function CtaBand({ site, headingId = "cta-band-title" }: { site: GlobalContent; headingId?: string }) {
  const cta = site.cta_band;
  return (
    <section aria-labelledby={headingId} data-cta-band className="on-dark bg-dark section-y text-center">
      <div className="container-site narrow">
        <h2 id={headingId} className="text-inverse">
          <ContentText text={cta.heading} />
        </h2>
        <p className="mt-3 text-inverse-muted">
          <ContentText text={cta.text} />
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-4 tablet:flex-row">
          <NavLink href={pageHref(site.nav_button.page)} className={buttonVariants()}>
            <ContentText text={cta.button} />
          </NavLink>
          <a href={`tel:${site.business.phone_link}`} className={buttonVariants({ variant: "outline-light" })}>
            <Phone aria-hidden="true" />
            <ContentText text={site.ui.cta_call} />
          </a>
        </div>
      </div>
    </section>
  );
}
