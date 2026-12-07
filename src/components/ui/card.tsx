import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/* DESIGN.md §7 cards; hover motion §9. Styles live in globals.css (.card*). */

type CardProps = ComponentProps<"div"> & {
  /** Lifts 4px with a deeper shadow and a blue border on hover or keyboard focus. */
  interactive?: boolean;
};

export function Card({ interactive = false, className, ...props }: CardProps) {
  return <div className={cn("card", interactive && "card-interactive", className)} {...props} />;
}

/** 44×44 tile with a Lucide icon in brand blue. */
export function CardIcon({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("card-icon", className)}>
      {children}
    </span>
  );
}

export function CardTitle({ className, ...props }: ComponentProps<"h3">) {
  return <h3 className={cn("text-primary", className)} {...props} />;
}

export function CardBody({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-1 flex-col gap-3 p-6", className)} {...props} />;
}

/** Frame for a photo; the photo zooms 1.03 inside it on card hover. */
export function CardMedia({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("card-media", className)} {...props} />;
}
