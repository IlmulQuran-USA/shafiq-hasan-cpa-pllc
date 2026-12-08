import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ContentText } from "@/components/preview/content-text";
import { prefetchFor } from "@/lib/site/pending-pages";
import { SectionHeader } from "./section-header";
import type { PageExtras } from "./types";

/**
 * "Other services": a row of links to the other service pages, placed before the FAQ
 * of a service page. Labels and addresses come from site.json `nav`, the heading from
 * `ui.other_services`. Each link is a 48px tile; the arrow nudges on hover (§9).
 */
export function RelatedLinks({
  related,
  headingId,
}: {
  related: NonNullable<PageExtras["related"]>;
  headingId: string;
}) {
  return (
    <>
      <SectionHeader heading={related.heading} headingId={headingId} center />
      <ul className="related-list reveal-group">
        {related.links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="related-link" {...prefetchFor(link.href)}>
              <ContentText text={link.label} />
              <ArrowRight aria-hidden="true" focusable="false" className="link-arrow" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
