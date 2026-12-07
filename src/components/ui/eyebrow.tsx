import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Section label: orange dash + uppercase blue text (DESIGN.md §4). `reveal` grows the
 *  dash as the section scrolls in (§9). */
export function Eyebrow({
  children,
  reveal = false,
  className,
}: {
  children: ReactNode;
  reveal?: boolean;
  className?: string;
}) {
  return (
    <p className={cn("eyebrow", reveal && "eyebrow-reveal", className)}>
      <span aria-hidden="true" className="eyebrow-dash" />
      {children}
    </p>
  );
}
