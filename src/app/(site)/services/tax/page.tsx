import type { Metadata } from "next";
import { ServicePage, serviceMetadata } from "@/components/pages/service-page";

/** /services/tax (content/pages/services/tax.json). Static; see ServicePage. */
export function generateMetadata(): Metadata {
  return serviceMetadata("services/tax");
}

export default function Page() {
  return <ServicePage pageKey="services/tax" />;
}
