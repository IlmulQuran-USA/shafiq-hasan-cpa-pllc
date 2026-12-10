import type { Metadata } from "next";
import { Lato, Source_Sans_3 } from "next/font/google";
import { getContentMode, getPage, getSite } from "@/lib/content";
import { rootMetadata } from "@/lib/site/metadata";
import "./globals.css";

/* DESIGN.md §4: Lato 700 for headings and the menu, Source Sans 3 for body text.
   Self-hosted by next/font (no request to Google at runtime), latin only, swap,
   with a size-matched system fallback so the swap does not shift the layout. */
const lato = Lato({
  weight: "700",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-lato",
  fallback: ["system-ui", "Segoe UI", "Arial", "sans-serif"],
});

const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-source-sans",
  fallback: ["system-ui", "Segoe UI", "Arial", "sans-serif"],
});

/** Site-wide defaults and the robots value of the mode (src/lib/site/metadata.ts). */
export function generateMetadata(): Metadata {
  return rootMetadata(getSite(), getPage("index"), getContentMode());
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  const site = getSite();
  return (
    <html lang={site.site.language} className={`${lato.variable} ${sourceSans.variable} h-full`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
