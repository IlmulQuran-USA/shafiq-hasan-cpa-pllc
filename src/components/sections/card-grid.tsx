import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ContentText } from "@/components/preview/content-text";
import { Card, CardBody, CardIcon } from "@/components/ui/card";
import { prefetchFor } from "@/lib/site/pending-pages";
import { pageHref } from "@/lib/site/routes";
import { ICONS } from "./icons";
import { SectionHeader } from "./section-header";
import type { SectionProps } from "./types";

/**
 * Service cards. The title is the link and stretches over the whole card, so the card
 * is one tap target with one clear link name (no repeated "Learn more"). Cards arrive
 * one after another as they are scrolled to (DESIGN.md §9).
 */
export function CardGrid({ section, headingId }: SectionProps<"cards">) {
  return (
    <>
      <SectionHeader
        eyebrow={section.eyebrow}
        heading={section.heading}
        intro={section.intro}
        headingId={headingId}
        center
      />
      <ul className="card-grid reveal-group">
        {section.items.map((item, i) => {
          const Icon = ICONS[item.icon];
          const href = pageHref(item.page);
          return (
            <li key={i}>
              <Card interactive className="h-full">
                <CardBody>
                  <CardIcon>
                    <Icon focusable="false" />
                  </CardIcon>
                  <h3 className="card-title">
                    <Link href={href} className="card-link card-title-link" {...prefetchFor(href)}>
                      <ContentText text={item.title} />
                      <ArrowRight aria-hidden="true" focusable="false" className="link-arrow" />
                    </Link>
                  </h3>
                  <p>
                    <ContentText text={item.text} />
                  </p>
                </CardBody>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}
