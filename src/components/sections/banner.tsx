import Link from "next/link";
import { getImageProps } from "next/image";
import { BadgeCheck, ChevronRight, Phone } from "lucide-react";
import type { ContentMode } from "@/lib/content";
import { ContentText } from "@/components/preview/content-text";
import { ButtonLink } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { TextLink } from "@/components/ui/text-link";
import { pageHref } from "@/lib/site/routes";
import { cn } from "@/lib/utils";
import { RATIO, SectionImage, focusStyle, imageShown } from "./section-image";
import type { Crumb, PageExtras, SectionImageData, SectionProps } from "./types";

/** Phones (DESIGN.md §5: ≤ 760px) get no banner photo; wider screens do. */
const WIDE = "(min-width: 761px)";
/** From 1081px the photo is as tall as the text beside it (up to 600px): cut to that height,
 *  the 4:3 file is drawn up to 632px wide (391-474px tall at 1081-1440). */
const SIZES = "(max-width: 1080px) min(calc(100vw - 48px), 640px), 640px";
/** 1×1 transparent GIF: what the <img> shows on phones, so phones download nothing. */
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * The first screen of an inner page (DESIGN.md §7): light blue, eyebrow, H1, one line,
 * the Free Consultation button with a Call button beside it, and optionally a photo.
 * Service pages add a breadcrumb trail and the firm's credentials, the Services
 * overview the credentials, the 404 page text links to Services and Contact (PageExtras).
 * Nothing here animates in (DESIGN.md §9 rule 4): this is the measured LCP.
 */
export function Banner({
  section,
  headingId,
  site,
  mode,
  extras = {},
}: SectionProps<"banner"> & { extras?: PageExtras }) {
  const credentials = extras.bannerCredentials ? site.business.credentials : [];
  const media = imageShown(section.image, mode);
  return (
    <div className={cn("banner-grid", media && "banner-with-media")}>
      <div className="banner-copy">
        {extras.breadcrumbs && extras.breadcrumbs.length > 1 && (
          <Breadcrumbs crumbs={extras.breadcrumbs} label={site.ui.breadcrumb} />
        )}
        {section.eyebrow && (
          <Eyebrow>
            <ContentText text={section.eyebrow} />
          </Eyebrow>
        )}
        <h1 id={headingId}>
          <ContentText text={section.heading} />
        </h1>
        {section.text && (
          <p className="banner-text">
            <ContentText text={section.text} />
          </p>
        )}

        {section.button && (
          <div className="hero-actions">
            <ButtonLink href={pageHref(section.button.page)}>
              <ContentText text={section.button.label} />
            </ButtonLink>
            <ButtonLink href={`tel:${site.business.phone_link}`} variant="outline">
              <Phone aria-hidden="true" focusable="false" />
              <ContentText text={site.ui.cta_call} />
            </ButtonLink>
          </div>
        )}

        {extras.bannerLinks && extras.bannerLinks.length > 0 && (
          <ul className="banner-links">
            {extras.bannerLinks.map((link) => (
              <li key={link.href}>
                <TextLink href={link.href}>
                  <ContentText text={link.label} />
                </TextLink>
              </li>
            ))}
          </ul>
        )}

        {credentials.length > 0 && (
          <ul className="hero-credentials banner-credentials">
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

      {media && section.image && <BannerImage image={section.image} mode={mode} />}
    </div>
  );
}

/**
 * Home › Services › Tax Services. The last step is the page itself (aria-current),
 * not a link. The matching BreadcrumbList JSON-LD is rendered by the page.
 */
function Breadcrumbs({ crumbs, label }: { crumbs: Crumb[]; label: string }) {
  return (
    <nav aria-label={label} className="breadcrumbs">
      <ol>
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={crumb.href}>
              {last ? (
                <span aria-current="page">
                  <ContentText text={crumb.label} />
                </span>
              ) : (
                <>
                  <Link href={crumb.href}>
                    <ContentText text={crumb.label} />
                  </Link>
                  <ChevronRight aria-hidden="true" focusable="false" className="breadcrumbs-sep" />
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * The banner photo, for screens wider than a phone only (owner decision, 2026-12-08):
 * a <picture> whose only real source has media="(min-width: 761px)", and a preload
 * with the same media query. A phone matches neither, so it shows the blank GIF in a
 * hidden box and downloads nothing. Missing photos: the shared slot (illustration, or
 * the yellow marker for a required one), hidden on phones the same way.
 */
function BannerImage({ image, mode }: { image: SectionImageData; mode: ContentMode }) {
  if (!image.exists) {
    return (
      <SectionImage
        image={image}
        ratio="4/3"
        mode={mode}
        sizes={SIZES}
        className={cn("hero-media", !(image.required && mode === "preview") && "banner-media")}
      />
    );
  }

  const r = RATIO["4/3"];
  const { props } = getImageProps({
    src: `/images/${image.file}`,
    alt: image.alt,
    width: r.width,
    height: r.height,
    sizes: SIZES,
  });
  return (
    <div className={cn("section-media", r.className, "hero-media banner-media")}>
      {/* The preload, as an element on this page only, with no href. Not react-dom `preload()`,
          and no href (React would turn it into the same hint): both travel in the prefetch
          data, so a desktop visitor scrolling /services downloaded every banner photo (Phase 7). */}
      <link
        rel="preload"
        as="image"
        fetchPriority="high"
        imageSrcSet={props.srcSet}
        imageSizes={props.sizes}
        media={WIDE}
      />
      <picture>
        <source media={WIDE} srcSet={props.srcSet} sizes={props.sizes} />
        {/* Art direction: next/image cannot hold a media-only source (getImageProps, docs "Art Direction"). */}
        <img
          src={BLANK}
          alt={props.alt}
          width={props.width}
          height={props.height}
          decoding="async"
          fetchPriority="high"
          style={focusStyle(image.file)}
          className="section-media-img"
        />
      </picture>
    </div>
  );
}
