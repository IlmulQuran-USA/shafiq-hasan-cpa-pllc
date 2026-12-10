import { BadgeCheck } from "lucide-react";
import { ContentText } from "@/components/preview/content-text";
import { SectionImage } from "./section-image";
import type { SectionProps } from "./types";

/**
 * The owner: real photo, name and title, bio, key facts, license and credentials as
 * text (CLAUDE.md §6), and a quote. The photo is `required`: while it is missing the
 * preview shows the yellow marker and the production build refuses the page. Never a
 * stock or AI image of Shafiq Hasan (CLAUDE.md §4).
 *
 * Facts are a <dl>: the label is read first, the value is shown first (CSS order).
 *
 * Used on About only, as the section under the banner: its photo is preloaded.
 */
export function Profile({ section, headingId, site, mode }: SectionProps<"profile">) {
  const proof = [site.business.license_line, ...site.business.credentials].filter((s) => s !== "");
  return (
    <div className="profile-grid">
      {/* Preloaded: on About this photo sits right under a banner with no image, so it is the
          page's one first-screen image and its LCP at 375, 412 and 1440 (Phase 7, measured with
          stand-in photos). Lazy loading would hold back the largest paint. */}
      <SectionImage
        image={section.image}
        ratio="4/5"
        preload
        mode={mode}
        // Desktop: 5 of 12 columns of the 1200px container after the 64px gap (.profile-grid).
        sizes="(max-width: 760px) min(calc(100vw - 48px), 400px), (max-width: 1080px) 400px, (max-width: 1248px) calc((100vw - 112px) * 5 / 12), 474px"
        className="profile-media reveal"
      />

      <div className="profile-copy">
        <header className="reveal">
          <h2 id={headingId}>
            <ContentText text={section.heading} />
          </h2>
          {section.subtitle && (
            <p className="profile-subtitle">
              <ContentText text={section.subtitle} />
            </p>
          )}
        </header>

        <div className="prose-block reveal">
          {section.paragraphs.map((p, i) => (
            <p key={i}>
              <ContentText text={p} />
            </p>
          ))}
        </div>

        {section.facts && section.facts.length > 0 && (
          <dl className="profile-facts reveal-group">
            {section.facts.map((fact, i) => (
              <div key={i} className="profile-fact">
                <dt>
                  <ContentText text={fact.label} />
                </dt>
                <dd>
                  <ContentText text={fact.value} />
                </dd>
              </div>
            ))}
          </dl>
        )}

        {proof.length > 0 && (
          <ul className="hero-credentials profile-credentials reveal">
            {proof.map((item, i) => (
              <li key={i}>
                <BadgeCheck aria-hidden="true" focusable="false" />
                <span>
                  <ContentText text={item} />
                </span>
              </li>
            ))}
          </ul>
        )}

        {section.quote && (
          <figure className="quote-box profile-quote reveal">
            <blockquote>
              <p>
                <ContentText text={section.quote.text} />
              </p>
            </blockquote>
            <figcaption>
              <ContentText text={section.quote.by} />
            </figcaption>
          </figure>
        )}
      </div>
    </div>
  );
}
