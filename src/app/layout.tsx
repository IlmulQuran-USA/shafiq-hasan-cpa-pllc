import type { Metadata } from "next";
import { Lato, Source_Sans_3 } from "next/font/google";
import { JsonLd } from "@/components/layout/json-ld";
import { getContentMode, getPage, getSite } from "@/lib/content";
import { accountingServiceJsonLd } from "@/lib/site/json-ld";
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

/**
 * Site-wide defaults (docs/02-SITE-STRUCTURE.md "SEO"). Each page sets its own title,
 * description, canonical URL and Open Graph values from its JSON (src/lib/site/metadata.ts);
 * the home page's are the fallback.
 * Preview deployments are never indexed (docs/03-CONTENT.md "Two modes").
 */
export function generateMetadata(): Metadata {
  const site = getSite();
  const home = getPage("index");
  const production = getContentMode() === "production";
  return {
    metadataBase: new URL(site.site.domain),
    title: home.title,
    description: home.description,
    openGraph: {
      type: "website",
      siteName: site.business.name,
      locale: "en_US",
      title: home.title,
      description: home.description,
    },
    robots: production ? { index: true, follow: true } : { index: false, follow: false },
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  const site = getSite();
  return (
    <html lang={site.site.language} className={`${lato.variable} ${sourceSans.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        {children}
        <JsonLd data={accountingServiceJsonLd(site)} />
      </body>
    </html>
  );
}
