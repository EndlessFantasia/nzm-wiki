import { z } from "zod";

const ref = z.string().trim().max(128);
const slots = z.strictObject({ "1": ref, "2": ref, "3": ref, "4": ref });
export const MAX_LOADOUT_CODE_LENGTH = 256;

export const buildDocument = z.strictObject({
  season: z.literal("s4.5"),
  title: z.string().trim().min(1).max(80),
  summary: z.string().trim().max(240),
  source: z.string().trim().max(80),
  tags: z.array(z.string().trim().min(1).max(16)).max(8),
  content: z.string().max(20000),
  weapons: z.strictObject({ primary: ref, secondary: ref, melee: ref }),
  loadoutCode: z.string().trim().max(MAX_LOADOUT_CODE_LENGTH).regex(/^[^\r\n]*$/).optional(),
  perks: z.strictObject({ primary: slots, secondary: slots }),
  talent: z.strictObject({
    tree: ref, light: ref, dark: ref,
    levels: z.record(z.string().regex(/^\d{1,12}$/), z.int().positive().max(40)),
  }),
});

export type BuildDocument = z.infer<typeof buildDocument>;
export type BuildRules = {
  weapons: Record<string, { useType: string; title: string; weaponTypeId?: number }>;
  perks: Record<string, { slot: number; weaponNames: string[]; weaponType: number[] }>;
  trees: Record<string, {
    pointLimit: number;
    light: string[];
    dark: string[];
    nodes: Record<string, { maxLevel: number; column: number; prerequisites: string[]; mutualGroup: string | null }>;
  }>;
};

export function checkLoadout(doc: BuildDocument, rules: BuildRules): string | null {
  const roles = { primary: "主武器", secondary: "副武器", melee: "近战武器" };
  for (const role of ["primary", "secondary", "melee"] as const) {
    const weapon = rules.weapons[doc.weapons[role]];
    if (weapon?.useType !== roles[role]) return `请重新选择${roles[role]}`;
    if (role === "melee") continue;
    for (const [slot, slug] of Object.entries(doc.perks[role])) {
      if (!slug) continue;
      const perk = rules.perks[slug];
      if (perk?.slot !== Number(slot) || (perk.weaponNames.length
        ? !perk.weaponNames.includes(weapon.title)
        : perk.weaponType.length && !perk.weaponType.includes(weapon.weaponTypeId ?? -1))) {
        return `${roles[role]}的 ${slot} 号槽插件不适用`;
      }
    }
  }
  const { tree, light, dark, levels } = doc.talent;
  const config = rules.trees[tree];
  if (!config?.light?.includes(light) || !config.dark.includes(dark)) return "请重新选择天赋和光暗被动";
  const groups = new Set<string>();
  let spent = 0;
  for (const [id, level] of Object.entries(levels)) {
    const node = config.nodes[id];
    if (!node || level > node.maxLevel) return "天赋节点或等级无效";
    if (node.mutualGroup) {
      if (groups.has(node.mutualGroup)) return "不能同时选择互斥天赋";
      groups.add(node.mutualGroup);
    }
    if (node.prerequisites.length && !node.prerequisites.some((pre) =>
      (levels[pre] ?? 0) >= (node.column >= 5 ? 1 : config.nodes[pre]?.maxLevel))) return "请先点满前置天赋";
    spent += level;
  }
  return spent > config.pointLimit ? "天赋点数超出上限" : null;
}
