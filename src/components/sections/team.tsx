import { ContentText } from "@/components/preview/content-text";
import { Card, CardBody } from "@/components/ui/card";
import { SectionHeader } from "./section-header";
import { SectionImage } from "./section-image";
import type { SectionProps } from "./types";

/**
 * The people of the firm: square headshot, name, role, one line. Real photos only
 * (REAL-04); until one arrives, a plain outline icon stands in, never a stock or AI
 * face (CLAUDE.md §4). The section is `hide_if_todo`, so the live site shows it only
 * once every name is filled. Static cards: no hover lift, nothing to click.
 */
export function Team({ section, headingId, mode }: SectionProps<"team">) {
  return (
    <>
      <SectionHeader heading={section.heading} headingId={headingId} center />
      <ul className="team-list reveal-group">
        {section.items.map((member, i) => (
          <li key={i} className="team-item">
            <Card className="h-full overflow-hidden">
              {member.image && (
                <SectionImage
                  image={member.image}
                  ratio="1/1"
                  mode={mode}
                  placeholder="person"
                  sizes="(max-width: 760px) calc(100vw - 48px), (max-width: 1080px) calc(50vw - 36px), 282px"
                  className="team-media"
                />
              )}
              <CardBody className="gap-1">
                <h3 className="card-title">
                  <ContentText text={member.name} />
                </h3>
                <p className="team-role">
                  <ContentText text={member.role} />
                </p>
                <p className="mt-2">
                  <ContentText text={member.text} />
                </p>
              </CardBody>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
