import { BadgeCheck } from "lucide-react";
import { getImageProps } from "next/image";
import { ContentText } from "@/components/preview/content-text";
import { cn } from "@/lib/utils";
import { RATIO, SectionImage } from "./section-image";
import type { SectionProps } from "./types";

/** Phones: the 104px square (.profile-has-photo). Tablets: up to 400px. Desktop: 5 of 12
 *  columns (404-474px), as tall as the text up to 600px, so the 4:5 file is drawn up to
 *  480px wide (.profile-grid, DESIGN.md §7). */
const SIZES = "(max-width: 760px) 104px, (max-width: 1080px) 400px, 480px";
/** Where the photo is preloaded: wider than a phone (as the banner, `banner.tsx`). */
const WIDE = "(min-width: 761px)";

/**
 * The owner: real photo, name and title, bio, key facts, license and credentials as
 * text (CLAUDE.md §6), and a quote. Never a stock or AI image of Shafiq Hasan (CLAUDE.md §4).
 *
 * The photo (REAL-01) is not required (the firm's answer Q7, 2026-12-13: not sent yet).
 * While its file is missing the section has no photo slot at all, in preview as on the
 * live site: one column, no placeholder box, nothing that shifts. When the file is added
 * under public/images the content gate lists it in the image manifest and the photo
 * shows again, with no code change. A section without a bio leaves the bio out.
 *
 * Facts are a <dl>: the label is read first, the value is shown first (CSS order).
 *
 * Used on About only, as the section under the banner.
 *
 * Phones (≤760px), when the photo exists: a small square photo (104px) beside the
 * heading, the bio, facts and quote full width below (DESIGN.md §7 "Profile", owner
 * decision 2026-12-10). At full width the portrait was the largest paint on the first
 * screen, and Lighthouse's simulation then waits for all the JavaScript (About LCP
 * 3.0–3.2 s, Phase 7); with the small photo the heading or the bio is the largest paint.
 * Tablet and desktop keep the large portrait.
 */
export function Profile({ section, headingId, site, mode }: SectionProps<"profile">) {
  const proof = [site.business.license_line, ...site.business.credentials].filter((s) => s !== "");
  // Preloaded on tablets and desktops only, lazy on phones: measured on a throttled
  // connection (1.6 Mbps, 150 ms, CPU ×4; 5 loads, median), preloading made the large photo,
  // the largest paint at 1440, arrive at 2.28 s instead of 2.87 s, while on a phone the early
  // fetch of the small photo held back the text, the largest paint there (2.03 s against
  // 1.76 s). Lighthouse mobile: 1.2-1.3 s either way.
  // A <link> element in the page, not react-dom `preload()` and with no href: a Server
  // Component's preload() call, and a <link> with an href (which React turns into the same
  // hint), travel in the page's prefetch data, so every desktop page that prefetched /about
  // (the header link) downloaded this photo. Without an href the element stays where it is
  // rendered, just before the photo: a preload is valid in <body>, and it is only on About.
  // Measured the same way: 2.40 s at 1440 (2.28 s in <head>, 2.87 s lazy), phones 1.76 s.
  let preloadLink = null;
  const hasPhoto = section.image.exists;
  if (hasPhoto) {
    const r = RATIO["4/5"];
    const { props } = getImageProps({
      src: `/images/${section.image.file}`,
      alt: "",
      width: r.width,
      height: r.height,
      sizes: SIZES,
    });
    preloadLink = <link rel="preload" as="image" imageSrcSet={props.srcSet} imageSizes={props.sizes} media={WIDE} />;
  }
  return (
    <div className={cn("profile-grid", hasPhoto ? "profile-has-photo" : "profile-no-photo")}>
      {preloadLink}
      {hasPhoto && (
        <SectionImage image={section.image} ratio="4/5" mode={mode} sizes={SIZES} className="profile-media reveal" />
      )}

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

        {section.paragraphs && section.paragraphs.length > 0 && (
          <div className="prose-block reveal">
            {section.paragraphs.map((p, i) => (
              <p key={i}>
                <ContentText text={p} />
              </p>
            ))}
          </div>
        )}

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
