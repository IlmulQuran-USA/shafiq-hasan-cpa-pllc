import type { Metadata } from "next";
import { ServicePage, serviceMetadata } from "@/components/pages/service-page";

/** /services/business-formation-consulting (content/pages/services/business-formation-consulting.json). Static; see ServicePage. */
export function generateMetadata(): Metadata {
  return serviceMetadata("services/business-formation-consulting");
}

export default function Page() {
  return <ServicePage pageKey="services/business-formation-consulting" />;
}
