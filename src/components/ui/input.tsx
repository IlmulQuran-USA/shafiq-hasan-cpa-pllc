import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Native text input, 48px tall, 17px text (DESIGN.md §7). */
export function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return <input type={type} className={cn("field-control", className)} {...props} />;
}
