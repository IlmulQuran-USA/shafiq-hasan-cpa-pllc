import { CalendarDays, Phone } from "lucide-react";
import { ContentText } from "@/components/preview/content-text";
import { Todo } from "@/components/preview/todo";
import { ButtonLink } from "@/components/ui/button";
import { SectionHeader } from "./section-header";
import type { SectionProps } from "./types";

/**
 * Online booking (/free-consultation; docs/02-SITE-STRUCTURE.md "Booking section"):
 * the booking page in an iframe, an "Open booking page" button that always works
 * (also when the frame is blocked or too small), then "Prefer to talk now?" with a
 * Call button.
 *
 * Speed (docs/00-PERFORMANCE.md §3): the iframe has `loading="lazy"`, so the
 * browser fetches the booking page only when the frame nears the screen, with no
 * JavaScript of ours. Its box has a fixed height, so nothing shifts when it arrives.
 *
 * `url` comes from `links.booking_url`. While it is a TODO it is empty: the preview
 * shows the yellow marker in the frame's place, and a production build is refused
 * (the content gate counts the TODO as a launch blocker).
 */
export function Booking({ section, headingId, site, mode }: SectionProps<"booking">) {
  const ui = site.ui;
  return (
    <div className="booking">
      <SectionHeader heading={section.heading} intro={section.text} headingId={headingId} />

      {section.url ? (
        <>
          <div className="booking-frame reveal">
            <iframe src={section.url} title={ui.booking_frame_title} loading="lazy" />
          </div>
          <p className="booking-open">
            <ButtonLink href={section.url}>
              <CalendarDays aria-hidden="true" focusable="false" />
              <ContentText text={ui.booking_open} />
              <span className="sr-only"> {ui.new_tab}</span>
            </ButtonLink>
          </p>
        </>
      ) : (
        mode === "preview" && (
          <div className="booking-frame booking-missing">
            <Todo>Booking link missing: links.booking_url in content/site.json</Todo>
          </div>
        )
      )}

      <div className="booking-talk reveal">
        <p className="booking-talk-label">
          <ContentText text={ui.booking_talk_now} />
        </p>
        <ButtonLink href={`tel:${site.business.phone_link}`} variant="outline">
          <Phone aria-hidden="true" focusable="false" />
          <ContentText text={ui.cta_call} />
        </ButtonLink>
      </div>
    </div>
  );
}
