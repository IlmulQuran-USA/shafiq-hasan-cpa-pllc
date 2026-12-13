import { industryNames } from "@/lib/content/industries";
import type { GlobalContent } from "@/lib/content/rules";
import type { LeadOptions } from "./schema";

/**
 * The allowed values of every select and radio group, from `content/site.json`
 * (docs/02-SITE-STRUCTURE.md "Forms"). The page passes them to the form, and
 * `submitLead` builds the same lists on the server, so a value outside them fails.
 * Industry: "Individual / Family", every industry A–Z, then "Other".
 */
export function leadOptions(site: Pick<GlobalContent, "form" | "industries">): LeadOptions {
  const f = site.form;
  const industries = industryNames(site.industries).sort((a, b) => a.localeCompare(b, "en"));
  return {
    service: f.service_options,
    preferred: f.preferred_contact_options,
    industry: [f.industry_first, ...industries, f.industry_last],
    heard: f.heard_about_options,
    bestTime: f.best_time_options,
  };
}
