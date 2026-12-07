import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/** Loading spinner in the current text color. The only looping motion (DESIGN.md §9). */
export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle aria-hidden="true" focusable="false" className={cn("spinner", className)} />;
}
