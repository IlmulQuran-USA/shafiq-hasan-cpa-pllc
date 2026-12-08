import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { prefetchFor } from "@/lib/site/pending-pages";
import { cn } from "@/lib/utils";
import { isInternal } from "./button";

type TextLinkProps = Omit<ComponentProps<"a">, "href"> & { href: string; children: ReactNode };

/** "Learn more →" (DESIGN.md §7): the underline grows from the left and the arrow
 *  slides 4px on hover (§9). */
export function TextLink({ href, className, children, ...props }: TextLinkProps) {
  const content = (
    <>
      {children}
      <ArrowRight aria-hidden="true" focusable="false" className="link-arrow" />
    </>
  );
  const classes = cn("link-underline", className);
  if (isInternal(href))
    return (
      <Link href={href} className={classes} {...prefetchFor(href)} {...props}>
        {content}
      </Link>
    );
  return (
    <a href={href} className={classes} {...props}>
      {content}
    </a>
  );
}
