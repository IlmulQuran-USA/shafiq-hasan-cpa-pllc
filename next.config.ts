import type { NextConfig } from "next";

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

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const nextConfig: NextConfig = {
  /* config options here */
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
    return oldSiteRedirects;
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;

