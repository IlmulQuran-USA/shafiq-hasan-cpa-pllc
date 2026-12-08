import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Native 24px checkbox inside its label; the row is at least 44px tall (tap target).
 * The check mark is an inline SVG beside the input, not a CSS mask image: a mask
 * `url()` is fetched at the first render even while the box is unchecked, which put
 * an extra image request before the first paint of /contact (Lighthouse CI, PR #7).
 */
export function Checkbox({
  label,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { label: ReactNode }) {
  return (
    <label className={cn("checkbox-row", className)}>
      <span className="checkbox-box">
        <input type="checkbox" className="checkbox" {...props} />
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="checkbox-mark"
        >
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
      <span>{label}</span>
    </label>
  );
}
