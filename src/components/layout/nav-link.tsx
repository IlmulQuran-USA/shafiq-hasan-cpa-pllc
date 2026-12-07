"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps, MouseEvent } from "react";
import { PENDING_PAGES } from "@/lib/site/pending-pages";
import { isCurrent } from "@/lib/site/routes";

type NavLinkProps = Omit<ComponentProps<typeof Link>, "href" | "prefix"> & {
  href: string;
  /** Also current on the pages below `href` (Services on /services/tax). */
  matchPrefix?: boolean;
};

/**
 * An internal link that knows the page being shown. Client component because the
 * shared layout stays mounted between pages, so only the browser knows the current
 * path: it sets aria-current="page", and on click it closes the popover it sits in
 * (mobile menu, Services menu, search), which would otherwise stay open after a
 * client-side navigation.
 */
export function NavLink({ href, matchPrefix = false, onClick, ...props }: NavLinkProps) {
  const pathname = usePathname();
  const current = isCurrent(pathname, href, matchPrefix);

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    const popover = event.currentTarget.closest("[popover]");
    if (popover instanceof HTMLElement && popover.matches(":popover-open")) popover.hidePopover();
  }

  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      onClick={handleClick}
      // TEMPORARY (Phase 3 removes it): no prefetch for pages that do not exist yet.
      {...(PENDING_PAGES.has(href) ? { prefetch: false } : {})}
      {...props}
    />
  );
}
