import type { Metadata } from "next";
import { ServicePage, serviceMetadata } from "@/components/pages/service-page";

/** /services/payroll (content/pages/services/payroll.json). Static; see ServicePage. */
export function generateMetadata(): Metadata {
  return serviceMetadata("services/payroll");
}

export default function Page() {
  return <ServicePage pageKey="services/payroll" />;
}
