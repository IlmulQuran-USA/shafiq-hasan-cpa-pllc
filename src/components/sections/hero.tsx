import { BadgeCheck, Check, Phone } from "lucide-react";
import { ContentError } from "@/lib/content/rules";
import { ContentText } from "@/components/preview/content-text";
import { ButtonLink, type ButtonVariant } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { pageHref } from "@/lib/site/routes";
import { SectionImage, imageShown } from "./section-image";
import { cn } from "@/lib/utils";
import type { SectionOf, SectionProps } from "./types";

type HeroButton = SectionOf<"hero">["buttons"][number];

/** The hero is light blue (DESIGN.md §7), so only dark-on-light button styles are readable. */
function variantFor(button: HeroButton): ButtonVariant {
  if (button.style === "primary" || button.style === "outline") return button.style;
  throw new ContentError(
    `Hero button "${button.label}" has style "${button.style}", which is white on the light hero. Use "primary" or "outline".`,
  );
}

/**
 * Top of the Home page: value proposition, the main call to action and the phone
 * number, then the trust line and the firm's credentials (CLAUDE.md §2: trust
 * signals near the top). Nothing here animates in (DESIGN.md §9 rule 4): the H1 and
 * the image are the first screen and the measured loading time (LCP).
 */
export function Hero({ section, headingId, site, mode }: SectionProps<"hero">) {
  const credentials = site.business.credentials;
  const media = imageShown(section.image, mode);
  return (
    <div className={cn("hero-grid", media && "hero-with-media")}>
      <div className="hero-copy">
        {section.eyebrow && (
          <Eyebrow>
            <ContentText text={section.eyebrow} />
          </Eyebrow>
        )}
        <h1 id={headingId}>
          <ContentText text={section.heading} />
        </h1>
        {section.text && (
          <p className="hero-text">
            <ContentText text={section.text} />
          </p>
        )}

        {section.buttons.length > 0 && (
          <div className="hero-actions">
            {section.buttons.map((button, i) =>
              "action" in button ? (
                <ButtonLink key={i} href={`tel:${site.business.phone_link}`} variant={variantFor(button)}>
                  <Phone aria-hidden="true" focusable="false" />
                  <ContentText text={button.label} />
                </ButtonLink>
              ) : (
                <ButtonLink key={i} href={pageHref(button.page)} variant={variantFor(button)}>
                  <ContentText text={button.label} />
                </ButtonLink>
              ),
            )}
          </div>
        )}

        {section.trust && section.trust.length > 0 && (
          <ul className="hero-trust">
            {section.trust.map((item, i) => (
              <li key={i}>
                <Check aria-hidden="true" focusable="false" />
                <span>
                  <ContentText text={item} />
                </span>
              </li>
            ))}
          </ul>
        )}

        {credentials.length > 0 && (
          <ul className="hero-credentials">
            {credentials.map((credential, i) => (
              <li key={i}>
                <BadgeCheck aria-hidden="true" focusable="false" />
                <span>
                  <ContentText text={credential} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {media && section.image && (
        <SectionImage
          image={section.image}
          ratio="4/3"
          preload
          mode={mode}
          // From 1081px as tall as the text (507-553px): the 4:3 file is drawn up to 740px wide.
          sizes="(max-width: 1080px) min(calc(100vw - 48px), 640px), 740px"
          className="hero-media"
        />
      )}
    </div>
  );
}
