/**
 * Static imports of every content file. This is the only place that reads
 * `content/`: the site and the content gate both go through it, so they always
 * see the same files. A new page file must be added here (the gate fails on an
 * unregistered file).
 *
 * No `server-only` here: the content gate imports this module from Node.
 */
import site from "../../../content/site.json";
import index from "../../../content/pages/index.json";
import about from "../../../content/pages/about.json";
import services from "../../../content/pages/services.json";
import accountingBookkeeping from "../../../content/pages/services/accounting-bookkeeping.json";
import tax from "../../../content/pages/services/tax.json";
import payroll from "../../../content/pages/services/payroll.json";
import irsRepresentation from "../../../content/pages/services/irs-representation.json";
import businessFormation from "../../../content/pages/services/business-formation-consulting.json";
import industries from "../../../content/pages/industries.json";
import contact from "../../../content/pages/contact.json";
import freeConsultation from "../../../content/pages/free-consultation.json";
import career from "../../../content/pages/career.json";
import privacy from "../../../content/pages/privacy.json";
import disclaimer from "../../../content/pages/disclaimer.json";
import thankYou from "../../../content/pages/thank-you.json";
import notFound from "../../../content/pages/404.json";
import type { PageKey } from "./schema";

export interface RawContent {
  site: unknown;
  pages: Record<PageKey, unknown>;
}

export const registry: RawContent = {
  site,
  pages: {
    index,
    about,
    services,
    "services/accounting-bookkeeping": accountingBookkeeping,
    "services/tax": tax,
    "services/payroll": payroll,
    "services/irs-representation": irsRepresentation,
    "services/business-formation-consulting": businessFormation,
    industries,
    contact,
    "free-consultation": freeConsultation,
    career,
    privacy,
    disclaimer,
    "thank-you": thankYou,
    "404": notFound,
  },
};
