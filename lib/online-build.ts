import { z } from "zod";
import type { BuildCatalog, BuildTree } from "./build-catalog";
import { buildDocument, type BuildDocument } from "./build-document";
import type { ResolvedBuildGuidePerkSet } from "./build-guides";
import { getSpentTalentPoints } from "./season-talent-builder";

export const publicGuide = z.object({
  id: z.uuid(), author: z.string(), publishedAt: z.number(), document: buildDocument,
});

export function defaultTalent(tree: BuildTree): BuildDocument["talent"] {
  return {
    tree: tree.id,
    light: (tree.light.find((p) => p.isDefault) ?? tree.light[0]).id,
    dark: (tree.dark.find((p) => p.isDefault) ?? tree.dark[0]).id,
    levels: {},
  };
}

export function newDocument(catalog: BuildCatalog): BuildDocument {
  const first = (role: string) => catalog.weapons.find((w) => w.useType === role)?.slug ?? "";
  const slots = { "1": "", "2": "", "3": "", "4": "" };
  return {
    title: "", summary: "", source: "", tags: [], content: "", season: "s4.5",
    weapons: { primary: first("主武器"), secondary: first("副武器"), melee: first("近战武器") },
    perks: { primary: slots, secondary: { ...slots } }, talent: defaultTalent(catalog.trees[0]),
  };
}

export function onlineCard(catalog: BuildCatalog, doc: BuildDocument, author: string, slug: string) {
  const tree = catalog.trees.find((t) => t.id === doc.talent.tree);
  const light = tree?.light.find((p) => p.id === doc.talent.light);
  const dark = tree?.dark.find((p) => p.id === doc.talent.dark);
  function weapon(role: keyof BuildDocument["weapons"]) {
    const item = catalog.weapons.find((w) => w.slug === doc.weapons[role]);
    return item && { ...item, href: `/weapons/${encodeURIComponent(item.slug)}` };
  }
  const primary = weapon("primary"), secondary = weapon("secondary"), melee = weapon("melee");
  if (!tree || !light || !dark || !primary || !secondary || !melee) return null;

  function perks(role: keyof BuildDocument["perks"]) {
    const result: ResolvedBuildGuidePerkSet = { 1: null, 2: null, 3: null, 4: null };
    for (const key of ["1", "2", "3", "4"] as const) {
      const slug = doc.perks[role][key];
      if (!slug) continue;
      const item = catalog.perks.find((p) => p.slug === slug);
      if (!item) return null;
      result[key] = { ...item, href: `/perks/${slug.split("/").map(encodeURIComponent).join("/")}` };
    }
    return result;
  }
  const main = perks("primary"), sub = perks("secondary");
  if (!main || !sub) return null;
  return {
    ...doc, slug, author, weapons: { primary, secondary, melee }, perks: { primary: main, secondary: sub },
    talent: {
      treeName: tree.name, treeIcon: tree.icon, passive: { name: `${light.name} / ${dark.name}` },
      route: `${getSpentTalentPoints(doc.talent.levels)} / ${tree.pointLimit} 点`,
      tree, light, dark, levels: doc.talent.levels,
    },
  };
}
export type OnlineCard = NonNullable<ReturnType<typeof onlineCard>>;
