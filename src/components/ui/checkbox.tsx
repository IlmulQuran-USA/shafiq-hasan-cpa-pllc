import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Native 24px checkbox inside its label; the row is at least 44px tall (tap target). */
export function Checkbox({
  label,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { label: ReactNode }) {
  return (
    <label className={cn("checkbox-row", className)}>
      <input type="checkbox" className="checkbox" {...props} />
      <span>{label}</span>
    </label>
  );
}
