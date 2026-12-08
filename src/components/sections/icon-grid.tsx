import { ContentText } from "@/components/preview/content-text";
import { cn } from "@/lib/utils";
import { ContentLink } from "./content-link";
import { ICONS } from "./icons";
import { SectionHeader } from "./section-header";
import type { SectionProps } from "./types";

/**
 * Industry tiles from `site.json` → `industries` (all of them, or the `only` list).
 * Each tile shows its group's icon; the icon color alternates between primary and
 * secondary blue by group (DESIGN.md §7). Tiles are not links: there is no page per
 * industry. `grouped` shows a heading per group (Industries page).
 */
export function IconGrid({ section, headingId, site }: SectionProps<"icon_grid">) {
  const groups = section.industries.map((group, g) => ({ ...group, tone: g % 2 === 0 ? "primary" : "secondary" }));
  return (
    <>
      <SectionHeader
        eyebrow={section.eyebrow}
        heading={section.heading}
        intro={section.intro}
        headingId={headingId}
        center
      />
      {section.grouped ? (
        groups.map((group, g) => (
          <div key={g} className="industry-group">
            <h3 className="industry-group-title reveal">
              <ContentText text={group.group} />
            </h3>
            <IndustryTiles items={group.items.map((name) => ({ name, icon: group.icon, tone: group.tone }))} />
          </div>
        ))
      ) : (
        <IndustryTiles
          items={groups.flatMap((group) => group.items.map((name) => ({ name, icon: group.icon, tone: group.tone })))}
        />
      )}
      {section.link && (
        <p className="section-link section-link-center reveal">
          <ContentLink link={section.link} site={site} />
        </p>
      )}
    </>
  );
}

function IndustryTiles({
  items,
}: {
  items: { name: string; icon: keyof typeof ICONS; tone: string }[];
}) {
  return (
    <ul className="industry-grid reveal-group">
      {items.map((item, i) => {
        const Icon = ICONS[item.icon];
        return (
          <li key={i} className="industry-tile">
            <Icon aria-hidden="true" focusable="false" className={cn("industry-icon", `industry-icon-${item.tone}`)} />
            <span>
              <ContentText text={item.name} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
