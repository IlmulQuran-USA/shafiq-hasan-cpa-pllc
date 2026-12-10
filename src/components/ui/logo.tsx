import Image from "next/image";
import Link from "next/link";
import { getSite } from "@/lib/content";
import { cn } from "@/lib/utils";

/* DESIGN.md §2. The PNG is 1021×268; at 48px tall it is 183px wide. */
const LOGO_SRC = "/images/brand/shafiq-hasan-cpa-logo.png";

/**
 * The firm's colour logo, linking home. Only on white or --bg-secondary.
 * The footer (--bg-dark) shows the firm's white logo (site-footer.tsx, DESIGN.md §2);
 * variant="text" is the firm name as white text, for --color-primary.
 */
export function Logo({
  variant = "image",
  className,
}: {
  variant?: "image" | "text";
  className?: string;
}) {
  const name = getSite().business.name;
  if (variant === "text")
    return (
      <Link href="/" className={cn("font-heading text-h3 font-bold text-inverse no-underline", className)}>
        {name}
      </Link>
    );
  return (
    // min-h-11: a 44px tap target on phones, where the logo itself is 40px tall (DESIGN.md §12).
    <Link href="/" className={cn("inline-flex min-h-11 items-center", className)}>
      <Image
        src={LOGO_SRC}
        alt={name}
        width={183}
        height={48}
        loading="eager"
        sizes="183px"
        style={{ height: "var(--logo-h)", width: "auto" }}
      />
    </Link>
  );
}
