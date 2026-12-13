import { ContentText } from "@/components/preview/content-text";
import { industryIcon, industryName } from "@/lib/content/industries";
import { cn } from "@/lib/utils";
import { ContentLink } from "./content-link";
import { ICONS } from "./icons";
import { SectionHeader } from "./section-header";
import type { SectionProps } from "./types";

/**
 * Industry tiles from `site.json` → `industries` (all of them, or the `only` list).
 * Each tile shows its own icon when the item has one, otherwise its group's; the icon
 * color alternates between primary and secondary blue by group (DESIGN.md §7). Tiles are not links: there is no page per
 * industry. `grouped` shows a heading per group (Industries page).
 *
 * Grouped, on phones (owner decision F9, 2026-12-08): the icon is shown once, beside
 * the group heading, and the industries are compact two-column rows, so the list is
 * about a third of the height of a wall of identical tiles. Wider screens keep tiles.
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
              <GroupIcon icon={group.icon} tone={group.tone} />
              <span>
                <ContentText text={group.group} />
              </span>
            </h3>
            <IndustryTiles grouped items={group.items.map((item) => tile(item, group))} />
          </div>
        ))
      ) : (
        <IndustryTiles items={groups.flatMap((group) => group.items.map((item) => tile(item, group)))} />
      )}
      {section.link && (
        <p className="section-link section-link-center reveal">
          <ContentLink link={section.link} site={site} />
        </p>
      )}
    </>
  );
}

type Group = SectionProps<"icon_grid">["section"]["industries"][number];

/** One tile: the industry's own icon when it has one, otherwise its group's; the group's tone. */
function tile(item: Group["items"][number], group: Group & { tone: string }) {
  return { name: industryName(item), icon: industryIcon(item, group), tone: group.tone };
}

function GroupIcon({ icon, tone }: { icon: keyof typeof ICONS; tone: string }) {
  const Icon = ICONS[icon];
  return (
    <Icon aria-hidden="true" focusable="false" className={cn("industry-group-icon", `industry-icon-${tone}`)} />
  );
}

function IndustryTiles({
  items,
  grouped = false,
}: {
  items: { name: string; icon: keyof typeof ICONS; tone: string }[];
  grouped?: boolean;
}) {
  return (
    <ul className={cn("industry-grid reveal-group", grouped && "industry-grid-grouped")}>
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
