import type { Crumb, PageExtras } from "@/components/sections/types";
import { ContentError, type GlobalContent } from "@/lib/content/rules";
import type { PageKey, ServiceSlug } from "@/lib/content/schema";
import { pageHref } from "./routes";

/** Content key of a service page: `services/<slug>`. */
export type ServiceKey = `services/${ServiceSlug}`;

/**
 * What a service page adds around its sections: breadcrumbs (Home › Services › this
 * service), the credentials under the banner and the "Other services" links. Labels
 * and addresses come from site.json `nav`, the heading from `ui.other_services`, so no
 * new copy. A service missing from the Services menu fails the build.
 */
export function serviceExtras(site: GlobalContent, key: ServiceKey): PageExtras {
  const home = site.nav.find((item) => item.page === "index");
  const services = site.nav.find((item) => item.page === "services");
  const self = services?.children?.find((child) => child.page === key);
  if (!home || !services || !self) {
    throw new ContentError(`site.json nav must list Home, Services and "${key}" under Services.`);
  }
  const crumb = (item: { label: string; page: PageKey }): Crumb => ({ label: item.label, href: pageHref(item.page) });
  return {
    breadcrumbs: [crumb(home), crumb(services), crumb(self)],
    bannerCredentials: true,
    related: {
      heading: site.ui.other_services,
      links: (services.children ?? []).filter((child) => child.page !== key).map(crumb),
    },
  };
}
