import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import about from "../../../content/pages/about.json";
import freeConsultation from "../../../content/pages/free-consultation.json";
import index from "../../../content/pages/index.json";
import accounting from "../../../content/pages/services/accounting-bookkeeping.json";
import formation from "../../../content/pages/services/business-formation-consulting.json";
import irs from "../../../content/pages/services/irs-representation.json";
import payroll from "../../../content/pages/services/payroll.json";
import tax from "../../../content/pages/services/tax.json";

/*
 * The generated pictures (2026-12-13, docs/handoff/05-Images-and-Licensing.md): each slot
 * names its WebP file, the file is there, and the alt text describes the picture. The
 * real photo of Shafiq Hasan (REAL-01) is not among them: its slots stay as they were,
 * and no generated picture is ever named or described as him, the staff or the office.
 */

type Slot = { file: string; alt: string; ref: string };

function slots(page: { sections: unknown[] }): Slot[] {
  const found: Slot[] = [];
  const walk = (o: unknown) => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (o && typeof o === "object") {
      const v = o as Record<string, unknown>;
      if (typeof v.file === "string" && v.file.startsWith("photos/")) found.push(v as unknown as Slot);
      Object.values(v).forEach(walk);
    }
  };
  walk(page.sections);
  return found;
}

const GENERATED: [string, Slot[], Slot][] = [
  [
    "Home, hero",
    slots(index),
    {
      file: "photos/hero-cpa-client-meeting-dallas.webp",
      ref: "AI-01",
      alt: "CPA meeting with small business owners in a Dallas office",
    },
  ],
  [
    "Home, Counting is our passion",
    slots(index),
    {
      file: "photos/client-meeting-financial-plan.webp",
      ref: "AI-03",
      alt: "An accountant explaining a financial plan to two clients",
    },
  ],
  [
    "Home, contact form",
    slots(index),
    { file: "photos/contact-client-support.webp", ref: "AI-18", alt: "An accountant typing on a laptop at a desk" },
  ],
  [
    "About, Who we are",
    slots(about),
    {
      file: "photos/accounting-desk-documents.webp",
      ref: "AI-11b",
      alt: "Financial reports, a calculator and a laptop on a desk",
    },
  ],
  [
    "Tax Services",
    slots(tax),
    {
      file: "photos/tax-preparation-services.webp",
      ref: "AI-04",
      alt: "An accountant going through tax papers with a client",
    },
  ],
  [
    "Accounting & Bookkeeping",
    slots(accounting),
    {
      file: "photos/accounting-bookkeeping-services.webp",
      ref: "AI-05",
      alt: "An accountant checking a financial report at a desk with two screens",
    },
  ],
  [
    "Payroll Services",
    slots(payroll),
    {
      file: "photos/payroll-services-small-business.webp",
      ref: "AI-06",
      alt: "A restaurant owner looking at a tablet while staff set the tables",
    },
  ],
  [
    "IRS Representation",
    slots(irs),
    {
      file: "photos/irs-representation-help.webp",
      ref: "AI-07",
      alt: "A client reading a letter at an accountant's desk",
    },
  ],
  [
    "Business Formation & Consulting",
    slots(formation),
    {
      file: "photos/business-formation-llc.webp",
      ref: "AI-08",
      alt: "Two business owners signing papers at a meeting",
    },
  ],
];

describe("the generated pictures", () => {
  for (const [where, pageSlots, expected] of GENERATED) {
    it(`${where}: ${expected.file}, present and WebP, with its alt text`, () => {
      expect(pageSlots).toContainEqual(expected);
      const bytes = readFileSync(path.join("public/images", expected.file));
      expect(bytes.subarray(0, 4).toString("latin1")).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString("latin1")).toBe("WEBP");
      expect(expected.alt).not.toMatch(/Shafiq|Hasan|our team|our staff|our office/i);
    });
  }

  it("the two slots of Shafiq Hasan's real photo are unchanged (the firm has not sent it)", () => {
    const real = [...slots(about), ...slots(freeConsultation)].filter((s) => s.ref === "REAL-01");
    expect(real).toHaveLength(2);
    for (const s of real)
      expect(s).toMatchObject({ file: "photos/shafiq-hasan-cpa.jpg", alt: "Shafiq Hasan, CPA, President" });
  });
});
