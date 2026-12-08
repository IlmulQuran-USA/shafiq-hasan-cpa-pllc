import type { Metadata } from "next";
import { JsonLd } from "@/components/layout/json-ld";
import { PageSections } from "@/components/sections/page-sections";
import { getPage, getSite } from "@/lib/content";
import { breadcrumbJsonLd } from "@/lib/site/json-ld";
import { pageMetadata } from "@/lib/site/metadata";
import { pageHref } from "@/lib/site/routes";
import { serviceExtras, type ServiceKey } from "@/lib/site/service-extras";

/**
 * The five service pages. Each has its own static route file
 * (`src/app/(site)/services/<slug>/page.tsx`, owner decision 2026-12-08) that only
 * names its key, so an unknown /services/… address gets the static 404 and no server
 * code runs. tests/unit/site/service-routes.test.ts keeps the route files and
 * content/pages/services/*.json in step.
 */
export function serviceMetadata(key: ServiceKey): Metadata {
  return pageMetadata(getPage(key), pageHref(key), getSite());
}

export function ServicePage({ pageKey }: { pageKey: ServiceKey }) {
  const site = getSite();
  const extras = serviceExtras(site, pageKey);
  return (
    <>
      <JsonLd data={breadcrumbJsonLd(site, extras.breadcrumbs ?? [])} />
      <PageSections page={getPage(pageKey)} extras={extras} />
    </>
  );
}
