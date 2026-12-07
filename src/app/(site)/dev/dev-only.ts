import { notFound } from "next/navigation";
import { getContentMode } from "@/lib/content";

/**
 * /dev pages are 404 on the live site (CONTENT_MODE=production). Call this first in
 * every /dev layout AND page: a page renders in parallel with its layout, so the
 * layout's check alone does not stop the page from running.
 */
export function devOnly(): void {
  if (getContentMode() === "production") notFound();
}
