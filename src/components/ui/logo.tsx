import Image from "next/image";
import Link from "next/link";
import { NavLink } from "@/components/layout/nav-link";
import { getSite } from "@/lib/content";
import { cn } from "@/lib/utils";

/*
 * DESIGN.md §2. The firm's two logo files and the size each is drawn at.
 * - colour: 1009×256 (the firm's file with its 6px empty margin trimmed, 2026-12-17), header, on white or
 *   --bg-secondary. 48px tall (189px wide), 40px on phones: the logo itself is as tall as the header button.
 * - white: 341×88 (the firm's file of 2026-12-14 with its empty margin trimmed), footer, on
 *   --bg-dark. The same height as the header logo: 48px tall (186px wide), 40px on phones (--logo-h).
 *   A new file gets a new name (…-v2): images are cached for 31 days (docs/00-PERFORMANCE.md).
 * `width`/`height` are the size at the larger height; the CSS sets the real height,
 * and next/image builds a 1x/2x srcset from the width.
 */
const COLOUR = { src: "/images/brand/shafiq-hasan-cpa-logo-v2.png", width: 189, height: 48 };
const WHITE = { src: "/images/brand/shafiq-hasan-cpa-logo-white-v2.png", width: 186, height: 48 };

/**
 * The firm's logo, linking home.
 * - "image" (default): the colour logo, for white or --bg-secondary. In the header, so eager.
 * - "white": the white logo, for --bg-dark (the footer). Below the first screen, so lazy;
 *   its box is reserved in CSS (.footer-logo img). Marks itself as the current page on Home.
 * - "text": the firm name as white text, for --color-primary.
 */
export function Logo({ variant = "image", className }: { variant?: "image" | "white" | "text"; className?: string }) {
  const name = getSite().business.name;
  if (variant === "text")
    return (
      <Link href="/" className={cn("font-heading text-h3 font-bold text-inverse no-underline", className)}>
        {name}
      </Link>
    );
  if (variant === "white")
    return (
      <NavLink href="/" className={cn("footer-logo", className)}>
        <Image src={WHITE.src} alt={name} width={WHITE.width} height={WHITE.height} loading="lazy" />
      </NavLink>
    );
  return (
    // min-h-11: a 44px tap target on phones, where the logo itself is 40px tall (DESIGN.md §12).
    <Link href="/" className={cn("inline-flex min-h-11 items-center", className)}>
      <Image
        src={COLOUR.src}
        alt={name}
        width={COLOUR.width}
        height={COLOUR.height}
        loading="eager"
        sizes="189px"
        style={{ height: "var(--logo-h)", width: "auto" }}
      />
    </Link>
  );
}
