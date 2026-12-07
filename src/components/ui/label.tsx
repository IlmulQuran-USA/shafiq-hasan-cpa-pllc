import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Visible field label in --text-heading. `required` adds a `*` in --error (DESIGN.md §7);
 *  the control itself carries `required`, so screen readers announce it once. */
export function Label({
  required = false,
  className,
  children,
  ...props
}: ComponentProps<"label"> & { required?: boolean }) {
  return (
    <label className={cn("field-label", className)} {...props}>
      {children}
      {required && (
        <span aria-hidden="true" className="field-required">
          *
        </span>
      )}
    </label>
  );
}
