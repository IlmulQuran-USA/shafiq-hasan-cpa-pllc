import { serializeJsonLd } from "@/lib/site/json-ld";

/** A schema.org data block. Not executed, so the static CSP does not block it. */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
