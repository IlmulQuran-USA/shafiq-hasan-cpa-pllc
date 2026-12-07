import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Native textarea, at least 140px tall, resizable up and down (DESIGN.md §7). */
export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn("field-control", className)} {...props} />;
}
