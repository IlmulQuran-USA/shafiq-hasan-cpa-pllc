import type { NextConfig } from "next";
import site from "./content/site.json";
import { headerRules } from "./src/lib/security/headers";

const to = (files: string[], destination: string) =>
  files.map((f) => ({ source: `/${f}.php`, destination, statusCode: 301 as const }));

// Every address of the old ProSites site, checked against the live site on 2026-12-07.
const oldSiteRedirects = [
  ...to(["index"], "/"),
  ...to(["about", "firmprofile"], "/about"),
  ...to(["services", "bizservices", "indservices"], "/services"),
  ...to(
    [
      "smallbiz", "auditing", "qbmain", "whyquickbooks", "quickbookssetup", "qbtraining",
      "quickanswers", "quicktuneup", "quickbookstips", "buyquickbooks", "nonprofit",
      "internalcontrols", "forensic_accounting", "litigation_support",
    ],
    "/services/accounting-bookkeeping",
  ),
  ...to(
    [
      "taxservices", "taxprep", "taxplanning", "taxcenter2", "taxduedates", "taxrates2",
      "taxpublications", "taxrefunds", "taxretention", "statetaxforms", "personalfinplan",
      "retirementplanning", "estateplan", "eldercare",
    ],
    "/services/tax",
  ),
  ...to(["payrollservice"], "/services/payroll"),
  ...to(["taxproblems"], "/services/irs-representation"),
  { source: "/:file(irs-[a-z]+\\.php)", destination: "/services/irs-representation", statusCode: 301 as const },
  ...to(
    ["formation", "cfoservices", "bizplan", "bankfinancing", "valuation", "succession", "cashmanagement"],
    "/services/business-formation-consulting",
  ),
  ...to(["contact"], "/contact"),
  ...to(["employment_opportunities"], "/career"),
  ...to(["privacy"], "/privacy"),
  ...to(["disclaimer"], "/disclaimer"),
  ...to(
    [
      "clientportal", "quick-send", "blog", "newsletter", "archive", "dailynews", "books", "links",
      "calc-section", "sitemap", "search", "reports", "resources", "life-events",
      "business-strategies", "investment-strategies", "frequently-asked-questions",
      "securitymeasures", "footerpages", "lb-subscribe", "rssfeed", "calcloader",
    ],
    "/",
  ),
  { source: "/:file(taxstrategies-[a-z]+\\.php)", destination: "/", statusCode: 301 as const },
];

/**
 * The old domain (the owner's decision, 2026-12-16): shafiqhasancpa.com and
 * www.shafiqhasancpa.com send every address, path and query kept, to the same address on
 * site.domain with a 301. An old .php address goes straight to its new page: one hop.
 * Matched on the Host header, anchored, so dev.shafiqhasancpa.com (the test address until
 * launch) never matches; and the rules do nothing until the old domain is added to the
 * Vercel project on launch day (docs/runbooks/launch.md). Next.js never redirects /_next/
 * (build files): those are the only addresses the old domain still answers itself.
 */
const OLD_DOMAIN_HOST = "^(?:www\\.)?shafiqhasancpa\\.com$";
const onOldDomain = [{ type: "host" as const, value: OLD_DOMAIN_HOST }];
const newSite = site.site.domain.replace(/\/+$/, "");
const oldDomainRedirects = [
  ...oldSiteRedirects.map((r) => ({
    ...r,
    has: onOldDomain,
    destination: `${newSite}${r.destination}`,
  })),
  {
    source: "/:path*",
    has: onOldDomain,
    destination: `${newSite}/:path*`,
    statusCode: 301 as const,
  },
];

const nextConfig: NextConfig = {
  // No "X-Powered-By: Next.js" header (docs/06-SECURITY.md → "Headers").
  poweredByHeader: false,
  // The firm's visit-counter setting (content/site.json analytics.visit_counter), written
  // into the build as a constant: with "off" the beacon's code is left out of every public
  // page, not only not rendered (src/components/layout/site-chrome.tsx).
  env: { VISIT_COUNTER: site.analytics.visit_counter },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // The only Server Action is the lead form (largest valid lead about 3 KB). The
    // default 1 MB lets one request carry far more work than any form needs.
    serverActions: { bodySizeLimit: "64kb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2678400, // 31 days
  },
  async redirects() {
    // The old domain's rules first: on that host they answer every address.
    return [...oldDomainRedirects, ...oldSiteRedirects];
  },
  async headers() {
    // Security headers on every path; the public CSP on every path but /admin
    // (src/lib/security/headers.ts). Static values: the CDN serves them with the cached pages.
    return headerRules({ dev: process.env.NODE_ENV === "development" });
  },
};

export default nextConfig;

