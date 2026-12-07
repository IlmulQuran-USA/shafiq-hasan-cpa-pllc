import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Native <select> with a Lucide chevron: no JavaScript, the phone's own picker,
 *  and works with React Hook Form's register (DESIGN.md §7). */
export function NativeSelect({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <div className="field-select">
      <select className={cn("field-control", className)} {...props}>
        {children}
      </select>
      <ChevronDown aria-hidden="true" focusable="false" />
    </div>
  );
}
