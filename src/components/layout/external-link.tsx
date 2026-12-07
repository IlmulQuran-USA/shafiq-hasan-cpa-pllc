import type { ComponentProps, ReactNode } from "react";

/** A link to another site: new tab, no opener, and a screen-reader note saying so. */
export function ExternalLink({
  href,
  newTabNote,
  children,
  ...props
}: Omit<ComponentProps<"a">, "target" | "rel"> & { href: string; newTabNote: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
      {children}
      <span className="sr-only"> {newTabNote}</span>
    </a>
  );
}
