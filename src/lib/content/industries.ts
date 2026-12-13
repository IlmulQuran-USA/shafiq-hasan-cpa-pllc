import type { ICON_KEYS, Site } from "./schema";

type IconKey = (typeof ICON_KEYS)[number];

type Group = Site["industries"][number];
type Item = Group["items"][number];

/** An industry's name, whether the item is a plain name or `{ name, icon }`. */
export function industryName(item: Item): string {
  return typeof item === "string" ? item : item.name;
}

/** The icon an industry shows: its own when it has one, otherwise its group's. */
export function industryIcon(item: Item, group: Pick<Group, "icon">): IconKey {
  return typeof item === "string" ? group.icon : item.icon;
}

/** Every industry name, in the order of `site.json`. */
export function industryNames(industries: readonly Group[]): string[] {
  return industries.flatMap((g) => g.items.map(industryName));
}
