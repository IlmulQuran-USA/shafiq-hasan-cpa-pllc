import type { SectionType } from "./types";

/**
 * TEMPORARY — Phase 3b and 3c replace every use. A section type that the schema knows
 * but that has no component yet. Pages are prerendered at build time, so a page that
 * uses one fails the build instead of showing an empty gap.
 */
export function notBuilt(type: SectionType): never {
  throw new Error(`Section type "${type}" has no component yet (Phase 3b / 3c).`);
}
