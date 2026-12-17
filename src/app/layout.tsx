import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { getContentMode, getPage, getSite } from "@/lib/content";
import { rootMetadata } from "@/lib/site/metadata";
import "./globals.css";

/* DESIGN.md §4: Plus Jakarta Sans for headings, the menu and body text: one variable file.
   Self-hosted by next/font (no request to Google at runtime), latin only, swap,
   with a size-matched system fallback so the swap does not shift the layout. */
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-jakarta",
  fallback: ["system-ui", "Segoe UI", "Arial", "sans-serif"],
});

/** Site-wide defaults and the robots value of the mode (src/lib/site/metadata.ts). */
export function generateMetadata(): Metadata {
  return rootMetadata(getSite(), getPage("index"), getContentMode());
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  const site = getSite();
  return (
    <html lang={site.site.language} className={`${jakarta.variable} h-full`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
