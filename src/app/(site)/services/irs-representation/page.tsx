import type { Metadata } from "next";
import { ServicePage, serviceMetadata } from "@/components/pages/service-page";

/** /services/irs-representation (content/pages/services/irs-representation.json). Static; see ServicePage. */
export function generateMetadata(): Metadata {
  return serviceMetadata("services/irs-representation");
}

export default function Page() {
  return <ServicePage pageKey="services/irs-representation" />;
}
