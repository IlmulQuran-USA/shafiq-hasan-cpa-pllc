/**
 * Small, fully filled-in content for unit tests. Tests add TODOs, reviews and
 * images where they need them, so they keep passing as the firm fills in the
 * real content.
 */
import realSite from "../../../content/site.json";
import type { Page, Section, Site } from "@/lib/content/schema";
import type { RuleContext } from "@/lib/content/rules";

export function makeSite(patch: (s: Site) => void = () => {}): Site {
  const site: Site = {
    business: {
      name: "Test CPA PLLC",
      name_display: "TEST CPA PLLC",
      tagline: "Certified Public Accountant",
      owner: "Test Owner, CPA",
      owner_title: "President",
      phone: "555-0100",
      phone_link: "+15550100",
      booking_phone: "555-0102",
      booking_phone_link: "+15550102",
      fax: "555-0101",
      whatsapp_number: "NONE",
      email: "info@example.com",
      street: "1 Main St",
      city: "Richardson",
      state: "TX",
      zip: "75080",
      country: "US",
      hours: "Mon–Fri 9–5",
      hours_schema: "Mo-Fr 09:00-17:00",
      holidays: [],
      states_served: ["Texas", "Florida"],
      map_link: "https://maps.example.com",
      license_line: "Licensed Texas CPA",
      credentials: ["Member of AICPA"],
      years_experience: "18",
      clients_served: "500",
      google_rating: "4.2 from 14 reviews",
      languages: "English",
    },
    site: { domain: "https://www.example.com", language: "en", copyright_year: "2026" },
    links: {
      client_portal: "https://portal.example.com",
      booking_url: "https://book.example.com",
      facebook: "https://facebook.com/example",
      linkedin: "NONE",
      instagram: "https://instagram.com/example",
      google_profile: "https://g.example.com",
      map_embed_url: "https://www.google.com/maps/embed?pb=test",
    },
    // The form labels are plain wording too.
    forms: {
      notify_email: "info@example.com",
      labels: structuredClone(realSite.forms.labels),
      email: structuredClone(realSite.forms.email),
    },
    analytics: { ga4_id: "", visit_counter: "off" },
    nav: [{ label: "Home", page: "index" }],
    nav_button: { label: "Free Consultation", page: "free-consultation" },
    footer: { about: "A CPA firm.", quick_links: [{ label: "About", page: "about" }] },
    cta_band: { heading: "Ready?", text: "Book now.", button: "Free Consultation" },
    // The layout labels are plain wording; the real ones are fine for tests.
    ui: structuredClone(realSite.ui),
    industries: [
      { group: "Retail", icon: "store", items: ["Gas Station", "Pharmacy"] },
      { group: "Food", icon: "utensils", items: ["Restaurant & Bar"] },
    ],
  };
  patch(site);
  return site;
}

export function makePage(sections: Section[], patch: Partial<Page> = {}): Page {
  return { title: "Test page", description: "A test page.", sections, ...patch };
}

export function makeCtx(
  mode: RuleContext["mode"],
  site: Site = makeSite(),
  existing: string[] = [],
): RuleContext {
  const files = new Set(existing);
  return { mode, site, imageExists: (f) => files.has(f) };
}

export const TODO = (what: string) => `{{TODO: ${what}}}`;
