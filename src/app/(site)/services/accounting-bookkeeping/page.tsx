import type { Metadata } from "next";
import { ServicePage, serviceMetadata } from "@/components/pages/service-page";

/** /services/accounting-bookkeeping (content/pages/services/accounting-bookkeeping.json). Static; see ServicePage. */
export function generateMetadata(): Metadata {
  return serviceMetadata("services/accounting-bookkeeping");
}

export default function Page() {
  return <ServicePage pageKey="services/accounting-bookkeeping" />;
}
