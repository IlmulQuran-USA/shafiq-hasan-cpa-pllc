import { Fragment } from "react";
import type { GlobalContent } from "@/lib/content";
import { ContentText } from "./content-text";

/**
 * A content string in which the firm's own email address and phone numbers become
 * `mailto:` and `tel:` links, so a visitor on a phone can tap them (Career, Privacy
 * Policy, Free Consultation). Only the exact `business.email`, `business.phone` and
 * `business.booking_phone` values are linked; the wording is unchanged. Everything
 * else renders as <ContentText>.
 */
export function LinkedText({ text, site }: { text: string; site: Pick<GlobalContent, "business"> }) {
  const { email, phone, phone_link, booking_phone, booking_phone_link } = site.business;
  const targets = [
    { value: email, href: `mailto:${email}` },
    { value: phone, href: `tel:${phone_link}` },
    { value: booking_phone, href: `tel:${booking_phone_link}` },
  ].filter((t) => t.value !== "" && text.includes(t.value));
  if (targets.length === 0) return <ContentText text={text} />;

  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(${targets.map((t) => escape(t.value)).join("|")})`);
  return (
    <>
      {text.split(pattern).map((part, i) => {
        const target = targets.find((t) => t.value === part);
        return target ? (
          <a key={i} href={target.href} className="inline-link">
            {part}
          </a>
        ) : (
          <Fragment key={i}>{part !== "" && <ContentText text={part} />}</Fragment>
        );
      })}
    </>
  );
}
