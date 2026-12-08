import type { GlobalContent } from "@/lib/content";
import { cn } from "@/lib/utils";
import { ExternalLink } from "./external-link";

/** Text links to the firm's real social profiles (TODO and NONE are already left out). */
export function SocialLinks({
  site,
  className,
  linkClassName,
}: {
  site: GlobalContent;
  className?: string;
  linkClassName?: string;
}) {
  if (site.social.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-5", className)}>
      {site.social.map((s) => (
        <li key={s.name}>
          <ExternalLink href={s.url} newTabNote={site.ui.new_tab} className={linkClassName}>
            {site.ui.social[s.name]}
          </ExternalLink>
        </li>
      ))}
    </ul>
  );
}
