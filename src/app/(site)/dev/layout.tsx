import type { Metadata } from "next";
import { devOnly } from "./dev-only";

/** Developer pages (/dev/*): never indexed, and 404 on the live site (CONTENT_MODE=production). */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function DevLayout({ children }: LayoutProps<"/dev">) {
  devOnly();
  return children;
}
