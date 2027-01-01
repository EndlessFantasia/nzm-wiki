import fs from "node:fs";
import path from "node:path";
import { getAllPublishedPerks } from "@/lib/perks";
import { getOverlimitCatalog, getOverlimitPreviewCatalog } from "@/lib/overlimit";
import { getActivePreview, getPreviewSeasonKey, isPreviewSeason } from "@/lib/content-preview";
import { getOverlimitMultiplierFacets } from "@/lib/overlimit-links";
import huntingSpeedrun from "@/data/guides/hunting-speedrun.json";
import originRunes from "@/data/origin/runes.json";
import originAffixes from "@/data/origin/affixes.json";
import originTalents from "@/data/origin/talents.json";
import { MULTIPLIER_PROVIDERS, MULTIPLIER_PROVIDER_EXCLUSIONS } from "@/lib/multiplier-data";
import { getLighthouseCatalog } from "../lib/lighthouse";

const root = process.cwd();
const { cards: overlimitCards } = getOverlimitCatalog();
const errors: string[] = [];
const linkedPerkIds = new Set(overlimitCards.flatMap(card => card.perkItemId ? [card.perkItemId] : []));
const perks = new Map(getAllPublishedPerks().map(perk => [perk.slug, perk]));
const coveredIds = new Set([
  ...MULTIPLIER_PROVIDERS.map((provider) => provider.id),
  ...MULTIPLIER_PROVIDER_EXCLUSIONS.map((exclusion) => exclusion.id),
]);
const speedrunCardsById = new Map(
  huntingSpeedrun.cards.map((card) => [card.cardId, card]),
);
const overlimitProviders = MULTIPLIER_PROVIDERS.filter(
  (provider) =>
    provider.source.type === "perk" && !isPreviewSeason(provider.source.season) && linkedPerkIds.has(provider.source.itemId),
);
const overlimitProviderByItemId = new Map(
  overlimitProviders.map((provider) => [provider.source.itemId, provider]),
);
const standaloneProviders = new Map(MULTIPLIER_PROVIDERS.flatMap(provider =>
  provider.source.type === "overlimit-card" && !provider.source.season ? [[provider.source.id, provider] as const] : []));

function requireFile(relativePath: string, label: string) {
  if (!fs.existsSync(path.join(root, relativePath))) {
    errors.push(`${label} 指向不存在的文件：${relativePath}`);
  }
}

for (const provider of MULTIPLIER_PROVIDERS) {
  const source = provider.source;
  switch (source.type) {
    case "perk": {
      const slug = `${isPreviewSeason(source.season) ? "preview/" : ""}slot-${source.slot}/${source.slug}`;
      const perk = perks.get(slug);
      if (!perk || perk.itemId !== source.itemId) errors.push(`${provider.id} 指向不存在或身份不符的插件：${slug}`);
      break;
    }
    case "weapon":
      requireFile(`data/weapons/${source.slug}.mdx`, provider.id);
      break;
    case "card": {
      requireFile(`data/cards/${source.slug}.mdx`, provider.id);
      const card = speedrunCardsById.get(source.cardId);
      if (!card || card.slug !== source.slug) {
        errors.push(`${provider.id} 指向的卡牌不在当前 38 张卡池`);
      }
      break;
    }
    case "overlimit-bond":
      // Old provider evidence may remain; only published stages receive links.
      break;
    case "overlimit-card":
      if (provider.id !== `overlimit-card:${source.season ? `${source.season}:` : ""}${source.id}`) errors.push(`${provider.id} 的超限来源身份不匹配`);
      break;
    case "lighthouse-card": {
      const catalog = getLighthouseCatalog();
      if (provider.id !== `lighthouse-card:${source.season}:${source.id}` || source.season !== catalog.season.id || !catalog.cards.some(card => card.id === source.id)) errors.push(`${provider.id} 的灯塔卡片身份不匹配`);
      break;
    }
    case "lighthouse-bond": {
      const catalog = getLighthouseCatalog();
      if (provider.id !== `lighthouse-bond:${source.season}:${source.name}:${source.count}` || source.season !== catalog.season.id || !catalog.bonds?.some(bond => bond.name === source.name && bond.effects.some(effect => effect.count === source.count))) errors.push(`${provider.id} 的灯塔羁绊身份不匹配`);
      break;
    }
    case "origin-rune":
      if (provider.id !== `origin-rune:${source.id}` ||
        !originRunes.runes.some((rune) => rune.id === source.id)) {
        errors.push(`${provider.id} 的原点强化来源身份不匹配`);
      }
      break;
    case "origin-affix":
      if (provider.id !== `origin-affix:${source.id}` ||
        !originAffixes.affixes.some((affix) => affix.id === source.id)) {
        errors.push(`${provider.id} 的原点词条来源身份不匹配`);
      }
      break;
    case "origin-talent":
      if (provider.id !== `origin-talent:${source.id}` ||
        !originTalents.talents.some((talent) => talent.id === source.id)) {
        errors.push(`${provider.id} 的原点天赋来源身份不匹配`);
      }
      break;
    case "post":
      requireFile(`data/posts/${source.slug}.mdx`, provider.id);
      break;
    case "season-talent":
      break;
  }
}

const currentIds = new Set([...perks.values()].filter(perk => !isPreviewSeason(perk.season)).map(perk => perk.itemId));
for (const itemId of linkedPerkIds) {
  if (!currentIds.has(itemId)) errors.push(`超限卡片显式关联了不存在的插件实体：${itemId}`);
}

for (const card of overlimitCards) {
  // An explicit card exclusion is also a reviewed result; a same-ID perk must not override it.
  const hasCardReview = coveredIds.has(`overlimit-card:${card.id}`);
  const provider = hasCardReview
    ? standaloneProviders.get(card.id)
    : card.perkItemId ? overlimitProviderByItemId.get(card.perkItemId) : undefined;
  const damageEffects = getOverlimitMultiplierFacets(card);

  if (!provider && damageEffects.length > 0) {
    errors.push(`超限卡片 ${card.id} ${card.name} 存在孤立 effect_values`);
    continue;
  }
  if (!provider) continue;

  const expected = [...new Set(provider.modifierTypeIds)].sort();
  const actual = damageEffects.sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    errors.push(
      `超限卡片 ${card.id} ${card.name} 的 effect_values 类型不匹配：期望 ${expected.join(", ")}，实际 ${actual.join(", ") || "无"}`,
    );
  }
}

const previewCatalog = getOverlimitPreviewCatalog();
const previewRelease = getActivePreview();
if (previewCatalog && previewRelease) {
  const season = getPreviewSeasonKey(previewRelease);
  for (const card of previewCatalog.cards) {
    const id = `overlimit-card:${season}:${card.id}`;
    const provider = MULTIPLIER_PROVIDERS.find(entry => entry.id === id);
    const expected = [...new Set(provider?.modifierTypeIds ?? [])].sort();
    const actual = getOverlimitMultiplierFacets(card).sort();
    if (JSON.stringify(expected) !== JSON.stringify(actual)) errors.push(`预览超限卡片增伤分面不一致：${id}`);
  }
}
if (errors.length > 0) throw new Error(`乘区引用校验失败：\n${errors.join("\n")}`);
console.log(`已核对 ${MULTIPLIER_PROVIDERS.length} 个乘区来源和超限关联。`);
