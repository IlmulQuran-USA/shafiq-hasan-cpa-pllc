import Image from "next/image";
import Link from "next/link";
import { getSite } from "@/lib/content";
import { cn } from "@/lib/utils";

/* DESIGN.md §2. The PNG is 1021×268; at 48px tall it is 183px wide. */
const LOGO_SRC = "/images/brand/shafiq-hasan-cpa-logo.png";

/**
 * The firm's logo, linking home. Only on white or --bg-secondary.
 * On dark backgrounds use variant="text": the firm name as white text.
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
    <Link href="/" className={cn("inline-flex items-center", className)}>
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
