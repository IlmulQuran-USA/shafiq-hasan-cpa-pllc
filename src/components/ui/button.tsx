import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { prefetchFor } from "@/lib/site/pending-pages";
import { cn } from "@/lib/utils";
import { Spinner } from "./spinner";

/* DESIGN.md §7 buttons. Styles live in globals.css (.btn, .btn-*). */
export type ButtonVariant = "primary" | "outline" | "outline-light";

export function buttonVariants({
  variant = "primary",
  className,
}: { variant?: ButtonVariant; className?: string } = {}): string {
  return cn("btn", `btn-${variant}`, className);
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: ButtonVariant;
  /** Shows a spinner before the text, sets aria-busy and blocks clicks. The text stays. */
  loading?: boolean;
};

export function Button({
  variant = "primary",
  loading = false,
  disabled,
  type = "button",
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonVariants({ variant, className })}
      {...props}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

type ButtonLinkProps = Omit<ComponentProps<"a">, "href"> & {
  href: string;
  variant?: ButtonVariant;
  children: ReactNode;
};

/** A link styled as a button. Internal paths use next/link (prefetched); tel:, mailto:
 *  and external URLs use a plain <a>; external ones open in a new tab. */
export function ButtonLink({ href, variant = "primary", className, ...props }: ButtonLinkProps) {
  const classes = buttonVariants({ variant, className });
  if (isInternal(href)) return <Link href={href} className={classes} {...prefetchFor(href)} {...props} />;
  const external = /^https?:\/\//.test(href);
  return (
    <a
      href={href}
      className={classes}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...props}
    />
  );
}

export const isInternal = (href: string) => href.startsWith("/") && !href.startsWith("//");
