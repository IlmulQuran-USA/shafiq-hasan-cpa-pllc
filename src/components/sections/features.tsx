import { ContentText } from "@/components/preview/content-text";
import { Card, CardBody, CardIcon } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ICONS } from "./icons";
import { SectionHeader } from "./section-header";
import type { SectionProps } from "./types";

/**
 * Reasons to choose the firm. Static cards (not links, so no hover lift that would
 * suggest a click). The last row is centred: optional items that are still missing
 * are dropped in production, and a lone card should not sit at the left.
 */
export function Features({ section, headingId }: SectionProps<"features">) {
  const cols = section.cols ?? 3;
  return (
    <>
      <SectionHeader heading={section.heading} headingId={headingId} center />
      <ul className={cn("feature-list reveal-group", `feature-cols-${cols}`)}>
        {section.items.map((item, i) => {
          const Icon = ICONS[item.icon];
          return (
            <li key={i} className="feature-item">
              <Card className="h-full">
                <CardBody className="feature-body">
                  <CardIcon>
                    <Icon focusable="false" />
                  </CardIcon>
                  <h3 className="card-title">
                    <ContentText text={item.title} />
                  </h3>
                  {item.text && (
                    <p>
                      <ContentText text={item.text} />
                    </p>
                  )}
                </CardBody>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}
