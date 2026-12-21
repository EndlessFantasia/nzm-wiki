import dualStar from "@/data/season-talents/s4/dual-star.json";
import blackHole from "@/data/season-talents/s4/black-hole.json";
import matrix from "@/data/season-talents/s4/matrix-symbiosis.json";
import rift from "@/data/season-talents/s4/rift-focus.json";
import passives from "@/data/season-talents/s4/passives.json";
import type { BuildRules } from "./build-document";
import { getLoadoutCatalog } from "./build-guide-editor";
import type { SeasonTalentPassiveData, SeasonTalentTreeData } from "./season-talent-builder";

export async function getBuildCatalog() {
  const options = passives.trees as Record<string, { light: SeasonTalentPassiveData[]; dark: SeasonTalentPassiveData[] }>;
  const trees: SeasonTalentTreeData[] = [dualStar, matrix, blackHole, rift];
  return {
    ...await getLoadoutCatalog(true),
    trees: trees.filter((tree) => !tree.draft).map((tree) => ({ ...tree, ...options[tree.id] })),
  };
}

export type BuildCatalog = Awaited<ReturnType<typeof getBuildCatalog>>;
export type BuildTree = BuildCatalog["trees"][number];

export function buildRules(catalog: BuildCatalog): BuildRules {
  return {
    weapons: Object.fromEntries(catalog.weapons.map(({ slug, title, useType, weaponTypeId }) =>
      [slug, { title, useType, weaponTypeId }])),
    perks: Object.fromEntries(catalog.perks.map(({ slug, slot, weaponNames, weaponType }) =>
      [slug, { slot, weaponNames, weaponType }])),
    trees: Object.fromEntries(catalog.trees.map(({ id, pointLimit, light, dark, nodes }) => [id, {
      pointLimit, light: light.map((p) => p.id), dark: dark.map((p) => p.id),
      nodes: Object.fromEntries(nodes.filter((n) => !n.isRoot).map(({ id, maxLevel, column, prerequisites, mutualGroup }) =>
        [id, { maxLevel, column, prerequisites, mutualGroup }])),
    }])),
  };
}
