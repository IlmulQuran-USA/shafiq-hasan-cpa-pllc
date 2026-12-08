import { ArrowRight } from "lucide-react";
import type { GlobalContent } from "@/lib/content";
import { ContentText } from "@/components/preview/content-text";
import { TextLink } from "@/components/ui/text-link";
import { pageHref } from "@/lib/site/routes";
import { cn } from "@/lib/utils";
import type { ContentLinkData } from "./types";

/**
 * A link from the content as a text link ("label →"). `page` links go through
 * next/link; an address opens in a new tab with a screen-reader note. An address that
 * is still a TODO is empty after the content rules (docs/03-CONTENT.md), so the label
 * is shown as plain text instead of a dead link (preview mode only: production refuses
 * the TODO).
 */
export function ContentLink({
  link,
  site,
  className,
}: {
  link: ContentLinkData;
  site: GlobalContent;
  className?: string;
}) {
  const label = <ContentText text={link.label} />;
  if ("page" in link) {
    return (
      <TextLink href={pageHref(link.page)} className={className}>
        {label}
      </TextLink>
    );
  }
  if (link.href === "") {
    return <span className={cn("link-pending", className)}>{label}</span>;
  }
  return (
    <a href={link.href} target="_blank" rel="noopener noreferrer" className={cn("link-underline", className)}>
      {label}
      <ArrowRight aria-hidden="true" focusable="false" className="link-arrow" />
      <span className="sr-only"> {site.ui.new_tab}</span>
    </a>
  );
}
