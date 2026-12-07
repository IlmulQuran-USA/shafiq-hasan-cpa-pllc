import { ViewTransition, type ReactNode } from "react";

/**
 * Page cross-fade on <Link> navigations (DESIGN.md §9). Only the page content fades;
 * the root group has no animation in globals.css, so the header and footer stay
 * still. It is opacity only, so reduced motion keeps it. Browser back/forward is
 * instant.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return <ViewTransition default="page-fade">{children}</ViewTransition>;
}
