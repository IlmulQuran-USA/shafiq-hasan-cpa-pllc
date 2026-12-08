import { ContentText } from "@/components/preview/content-text";
import { ContentLink } from "./content-link";
import { SectionHeader } from "./section-header";
import type { SectionProps } from "./types";

/**
 * Client reviews in quote boxes. Only real reviews, given with the clients'
 * permission: the section is `hide_if_todo`, so the live site shows nothing until
 * they arrive. No star ratings: the content has none, and stars would be invented.
 */
export function Reviews({ section, headingId, site }: SectionProps<"reviews">) {
  return (
    <>
      <SectionHeader heading={section.heading} headingId={headingId} center />
      <ul className="review-list reveal-group">
        {section.items.map((item, i) => (
          <li key={i}>
            <figure className="quote-box h-full">
              <blockquote>
                <p>
                  <ContentText text={item.quote} />
                </p>
              </blockquote>
              <figcaption>
                <span className="review-name">
                  <ContentText text={item.name} />
                </span>
                <span className="review-detail">
                  <ContentText text={item.detail} />
                </span>
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
      {section.link && (
        <p className="section-link section-link-center reveal">
          <ContentLink link={section.link} site={site} />
        </p>
      )}
    </>
  );
}
