import passives from "@/data/season-talents/s3/passives.json";
import grapplingHook from "@/data/season-talents/s3/grappling-hook.json";
import ironFist from "@/data/season-talents/s3/iron-fist.json";
import zero from "@/data/season-talents/s3/zero.json";
import s4DualStar from "@/data/season-talents/s4/dual-star.json";
import s4Matrix from "@/data/season-talents/s4/matrix-symbiosis.json";
import s4BlackHole from "@/data/season-talents/s4/black-hole.json";
import s4Passives from "@/data/season-talents/s4/passives.json";
import originRunes from "@/data/origin/runes.json";
import originAffixes from "@/data/origin/affixes.json";
import { loadModifierProviderRegistry } from "./num-modifier/provider-registry";
import { syncLegacyProviders } from "./s0s1-season-talents/providers";
import { syncS2Providers } from "./s2-season-talents/providers";
import { isLighthouseProvidersCurrent } from "./lighthouse/providers";
import lighthouseEvidence from "../data/lighthouse/evidence.json";
import { getS2TalentTree, S2_TALENT_IDS } from "../lib/s2-season-talents";
import { getAllPublishedPerks } from "../lib/perks";
import { isPreviewSeason } from "../lib/content-preview";
import { getOverlimitCatalog } from "../lib/overlimit";

const errors: string[] = [];
const sourceRegistry = loadModifierProviderRegistry();
if (!isLighthouseProvidersCurrent(sourceRegistry, lighthouseEvidence as Parameters<typeof isLighthouseProvidersCurrent>[1])) errors.push("灯塔乘区来源过期，运行 tsx scripts/lighthouse/providers.ts --write");
syncLegacyProviders();
syncS2Providers();
const coveredIds = new Set([...sourceRegistry.providers, ...sourceRegistry.exclusions].map(entry => entry.id));
for (const rune of originRunes.runes) {
  if (!coveredIds.has(`origin-rune:${rune.id}`)) {
    errors.push(`原点强化缺少来源审计：${rune.id} ${rune.name}`);
  }
}

for (const affix of originAffixes.affixes) {
  if (!coveredIds.has(`origin-affix:${affix.id}`)) {
    errors.push(`原点词条缺少来源审计：${affix.id} ${affix.name}`);
  }
}

const linked = new Set(getOverlimitCatalog().cards.map(card => card.perkItemId));
const coveredPerks = new Set([...sourceRegistry.providers, ...sourceRegistry.exclusions].flatMap(({ source }) =>
  source.type === "perk" ? [`perk:${isPreviewSeason(source.season) ? `${source.season}:` : ""}${source.itemId}`] : []));
for (const perk of getAllPublishedPerks()) {
  const preview = isPreviewSeason(perk.season);
  if (perk.collectModItem !== 1 && !preview && !linked.has(perk.itemId)) continue;
  const key = `perk:${preview ? `${perk.season}:` : ""}${perk.itemId}`;
  if (!coveredPerks.has(key)) errors.push(`插件来源未审定：${key} ${perk.name}`);
}
for (const card of getOverlimitCatalog().cards) {
  if (!card.perkItemId && !coveredIds.has(`overlimit-card:${card.id}`)) errors.push(`独立超限卡片未审定：${card.id}`);
}

for (const treeId of S2_TALENT_IDS) {
  const tree = getS2TalentTree(treeId)!;
  for (const entry of [...tree.nodes, ...tree.passives]) {
    const covered = [...sourceRegistry.providers, ...sourceRegistry.exclusions].some(({ source }) =>
      source.type === "season-talent" && source.season === "s2" && source.tree === tree.id &&
      ("descriptions" in entry ? source.nodeId === entry.id : source.passiveId === entry.id));
    if (!covered) errors.push(`S2 天赋未处理：${tree.id} ${entry.id} ${entry.name}`);
  }
}

for (const tree of [zero, ironFist, grapplingHook]) {
  for (const node of tree.nodes) {
    const id = `season:s3:${tree.id}:${node.id}`;
    if (!coveredIds.has(id)) errors.push(`S3 节点未处理：${id} ${node.name}`);
  }
}
for (const passive of passives.passives) {
  const id = `season:s3:passive:${passive.id}`;
  if (!coveredIds.has(id)) errors.push(`S3 被动未处理：${id} ${passive.name}`);
}

for (const tree of [s4DualStar, s4Matrix, s4BlackHole]) {
  const options = s4Passives.trees[tree.id as keyof typeof s4Passives.trees];
  const entries = [
    ...tree.nodes.map(node => ({ id: node.id, name: node.name, passive: false })),
    ...[...options.light, ...options.dark].map(passive => ({ id: passive.id, name: passive.name, passive: true })),
  ];
  for (const entry of entries) {
    const id = `season:s4:${tree.id}:${entry.passive ? "passive:" : ""}${entry.id}`;
    if (!coveredIds.has(id)) errors.push(`S4 天赋未处理：${id} ${entry.name}`);
  }
}

if (errors.length) throw new Error(errors.join("\n"));
console.log("来源覆盖审计通过。");
