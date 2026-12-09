import realSiteJson from "../../../content/site.json";
import { SiteSchema } from "@/lib/content/schema";
import { prepareGlobal } from "@/lib/content/rules";
import { leadOptions } from "@/lib/forms/options";
import { makeCtx } from "../content/fixtures";

/** The real site content, prepared as the pages and the Server Action see it. */
export const realSite = SiteSchema.parse(realSiteJson);
export const site = prepareGlobal(realSite, makeCtx("preview", realSite)).value;
export const options = leadOptions(site);

export const validContact = {
  form: "contact",
  first_name: "Ada",
  last_name: "Lovelace",
  company: "",
  email: "ada@example.com",
  phone: "(214) 555-0100",
  preferred_contact: "Email",
  service: "Tax Services",
  industry: "",
  message: "Hello",
  heard_about: "",
  reminders: false,
};

export const validHome = {
  form: "home",
  name: "Grace Hopper",
  email: "grace@example.com",
  phone: "214-555-0101",
  service: "Payroll Services",
  preferred_contact: "Phone",
  message: "",
};

export const validCallback = {
  form: "callback",
  name: "Alan Turing",
  phone: "+1 214 555 0102",
  service: "IRS Problem",
  best_time: "Morning",
};
