import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Section label: uppercase blue text above a heading (DESIGN.md §4). */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("eyebrow", className)}>{children}</p>;
}
