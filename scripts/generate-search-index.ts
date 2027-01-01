import fs from "fs";
import path from "path";
import { pathToFileURL } from "node:url";
import { writeGenerated } from "./write-generated";
import matter from "gray-matter";
import { pinyin } from "pinyin-pro";
import {
  getFullReloadTime,
  getMainDamageSource,
  getResolvedFieldValue,
} from "../lib/weapon-consumers";
import type { ResolvedWeapon } from "../lib/weapon-resolver";
import { getAllOverlimitCards } from "../lib/overlimit-cards";
import { getOverlimitCatalog, getOverlimitPreviewCatalog } from "../lib/overlimit";
import type { OverlimitCatalog } from "../lib/overlimit-catalog";
import { ORIGIN_RUNE_CATALOG } from "../lib/origin-rune-catalog";
import { getOriginRuneHref, ORIGIN_RUNE_QUALITY_STYLES, type OriginRune } from "../lib/origin-runes";
import { getStatusEffectCatalog, getStatusEffectSearchDocuments } from "../lib/status-effects";
import { getSummonSearchDocuments } from "../lib/summons";
import summonData from "../data/summons.json";
import towerTech from "../data/tower-defense/technology.json";
import { resolveTrap } from "../lib/trap-schema";
import { SURVIVAL_CODEX } from "../lib/survival-codex";
import { ALL_SPEEDRUN_CARDS, HUNTING_SPEEDRUN_SEASON, HUNTING_SPEEDRUN_TACTICAL_PROPS } from "../lib/hunting-speedrun";
import { TIME_HUNT_MAPS, TIME_HUNT_SKILLS, TIME_HUNT_TREASURES } from "../lib/time-hunt";
import { getAllResolvedWeapons } from "../lib/weapons";
import { catalogs, dropSourceTerms, itemGroup, itemHref, itemKeywords, type CatalogKind } from "../lib/collection-catalog";
import { getCollections } from "../lib/collection-data";
import { BOSS_DIFFICULTIES } from "../lib/boss-health";
import { ENEMY_KINDS, bossStageIds, getBossStages, type EnemyKind } from "../lib/enemy-catalog";
import { UNCONFIRMED_AREA } from "../lib/enemy-area-health";
import { hasMonsterAppearance, type MonsterAppearance } from "../lib/hunter-monster-health";
import { getLcMapMeta } from "../lib/lc-maps";
import type { SearchItem as SearchRecord } from "../lib/search";
import { getAllPublishedPerks, getPerkDocument } from "../lib/perks";
import { getPerkPreviewCatalog } from "../lib/perk-preview";
import { getActivePreview, getPreviewSeasonKey, isPreviewSeason } from "../lib/content-preview";
import { getReleasePreview } from "../lib/release-preview";
import { getLighthouseCatalog } from "../lib/lighthouse";
import { getS2TalentTree, S2_TALENT_IDS } from "../lib/s2-season-talents";
import { getLegacyTalentCatalog } from "../lib/s0s1-season-talents";
import { RARITY_NUM_MAP } from "../constants/common";
import type { OverlimitCard, Perk } from "../types";

export interface SearchItem extends SearchRecord {
  slug: string;
}

const publicDir = path.join(process.cwd(), "public");
const publicAssetCache = new Map<string, string | undefined>();

function resolvePublicIcon(candidate: string | null | undefined): string | undefined {
  if (!candidate) return undefined;
  const normalized = candidate.startsWith("/") ? candidate : `/${candidate}`;
  if (publicAssetCache.has(normalized)) return publicAssetCache.get(normalized);

  const directFile = path.join(publicDir, normalized.slice(1));
  if (fs.existsSync(directFile)) {
    publicAssetCache.set(normalized, normalized);
    return normalized;
  }
  if (normalized.endsWith(".png")) {
    const webpPath = `/webp${normalized.replace(/\.png$/, ".webp")}`;
    if (fs.existsSync(path.join(publicDir, webpPath.slice(1)))) {
      publicAssetCache.set(normalized, normalized);
      return normalized;
    }
  }
  publicAssetCache.set(normalized, undefined);
  return undefined;
}

function resolveFirstPublicIcon(candidates: readonly (string | null | undefined)[]): string | undefined {
  for (const candidate of candidates) {
    const resolved = resolvePublicIcon(candidate);
    if (resolved) return resolved;
  }
  return undefined;
}

const OVERLIMIT_QUALITY_LABELS: Record<number, string> = {
  3: "紫卡",
  4: "金卡",
  5: "橙卡",
};

const MAX_PINYIN_KEYWORD_LENGTH = 16;
const MAX_PINYIN_TITLE_LENGTH = 48;
const CJK_PATTERN = /[\u4e00-\u9fff]/;
const TEMPLATE_PATTERN = /[{}<>]/;
const SENTENCE_PUNCTUATION_PATTERN = /[，。；！？]/;

const baseDir = path.join(process.cwd(), "data");

// 分类映射
const categoryMap: Record<string, string> = {
  weapons: "武器",
  perks: "特性",
  traps: "陷阱",
  "enemies/lc/boss": "首领",
  "enemies/lc/monsters": "猎场怪物",
  "enemies/td": "塔防敌人",
  cards: "猎场竞速",
  posts: "文章",
  builds: "搭配攻略",
};

// 路径映射（用于生成实际的访问路径）
const pathMap: Record<string, string> = {
  weapons: "/weapons",
  perks: "/perks",
  traps: "/traps",
  "enemies/lc/boss": "/bosses",
  "enemies/lc/monsters": "/enemies/lc/monsters",
  "enemies/td": "/enemies/td",
  cards: "/cards",
  posts: "/posts",
  builds: "/builds",
};

export function getBuildGuideSearchKeywords(data: Record<string, unknown>): string[] {
  const weapons = data.weapons as
    | { primary?: unknown; secondary?: unknown; melee?: unknown }
    | undefined;
  const perks = data.perks as
    | {
        primary?: Record<string, unknown>;
        secondary?: Record<string, unknown>;
      }
    | undefined;
  const talent = data.talent as
    | { tree?: unknown; passive?: unknown; route?: unknown }
    | undefined;
  const treeNames: Record<string, string> = {
    zero: "零点",
    "grappling-hook": "劫掠钩锁",
    "iron-fist": "铁拳狂徒",
  };
  const passiveFile = path.join(
    baseDir,
    "season-talents",
    "s3",
    "passives.json",
  );
  const passiveNames = fs.existsSync(passiveFile)
    ? new Map(
        (
          JSON.parse(fs.readFileSync(passiveFile, "utf8")) as {
            passives: Array<{ id: string; name: string }>;
          }
        ).passives.map((passive) => [passive.id, passive.name]),
      )
    : new Map<string, string>();
  const perkSlugs = [
    ...Object.values(perks?.primary ?? {}),
    ...Object.values(perks?.secondary ?? {}),
  ].filter((value): value is string => typeof value === "string");
  const tree = typeof talent?.tree === "string" ? talent.tree : "";
  const passive = typeof talent?.passive === "string" ? talent.passive : "";

  return [
    "S3",
    typeof data.summary === "string" ? data.summary : "",
    typeof data.source === "string" ? data.source : "",
    typeof weapons?.primary === "string" ? weapons.primary : "",
    typeof weapons?.secondary === "string" ? weapons.secondary : "",
    typeof weapons?.melee === "string" ? weapons.melee : "",
    ...perkSlugs,
    ...perkSlugs.map((slug) => slug.split("/").at(-1) ?? slug),
    tree,
    treeNames[tree] ?? "",
    passive,
    passiveNames.get(passive) ?? "",
    typeof talent?.route === "string" ? talent.route : "",
  ].filter(Boolean);
}

export function scanDirectory(dirPath: string, relativePath: string = ""): SearchItem[] {
  const results: SearchItem[] = [];

  if (!fs.existsSync(dirPath)) {
    return results;
  }

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);

    if (entry.isDirectory()) {
      // 武器及插件从发布服务注入，预览编辑草稿不生成路由。
      if (["weapons", "perks", "perk-preview", "release-preview"].includes(entry.name)) continue;
      // 路由组目录（以括号开头）不包含在 slug 中
      if (entry.name.startsWith("(")) {
        results.push(...scanDirectory(fullPath, relativePath));
      } else {
        const currentRelativePath = relativePath
          ? `${relativePath}/${entry.name}`
          : entry.name;
        results.push(...scanDirectory(fullPath, currentRelativePath));
      }
    } else if (entry.name.endsWith(".mdx")) {
      const fileContent = fs.readFileSync(fullPath, "utf-8");
      let data;
      try { data = matter(fileContent).data; }
      catch (cause) {
        if (process.env.NODE_ENV !== "development") throw new Error(`${fullPath}: ${cause}`, { cause });
        console.warn(`[搜索] ${fullPath} 暂不可用`, String(cause));
        continue;
      }

      // 迁入图鉴的旧文章只保留静态跳转，不生成重复结果。
      if (data.draft || data.catalog) continue;

      const fileName = entry.name.replace(/\.mdx$/, "");
      const slug = relativePath ? `${relativePath}/${fileName}` : fileName;

      // 猎场精英敌人尚未有公开路由，不生成失效的旧前缀链接。
      if (slug.startsWith("enemies/lc/elite/")) continue;

      // 确定分类
      let category = "其他";
      let urlPath = "";

      for (const [prefix, cat] of Object.entries(categoryMap)) {
        if (slug.startsWith(prefix)) {
          category = cat;
          break;
        }
      }

      // 确定 URL 路径
      for (const [prefix, p] of Object.entries(pathMap)) {
        if (slug.startsWith(prefix)) {
          const remainder = slug.slice(prefix.length);
          urlPath = p + remainder;
          break;
        }
      }

      if (!urlPath) {
        urlPath = `/${slug}`;
      }

      // 收集关键词
      const keywords: string[] = [];
      const locations: string[][] = [];
      let subtitle: string | undefined;
      if (category === "猎场竞速") {
        const card = ALL_SPEEDRUN_CARDS.find(card => card.slug === fileName);
        if (!card) throw new Error(`未纳入猎场竞速图鉴的卡片：${fileName}`);
        const type = card.type === "buff" ? "增益卡片" : "减益卡片";
        const season = card.cardId in HUNTING_SPEEDRUN_SEASON.cardWeights ? HUNTING_SPEEDRUN_SEASON.season : "往期";
        keywords.push(category, "卡牌", type, season, String(card.cardId), card.effect);
        subtitle = joinSubtitle([type, season]);
      }
      if (category === "猎场怪物" || category === "首领" || category === "塔防敌人") {
        const kind = category === "首领" ? "首领" : ENEMY_KINDS[(data.kind ?? data.type) as EnemyKind];
        const maps = new Set<string>([data.map ?? []].flat());
        const addLocation = (map: string, area: string, difficulty: string) => {
          maps.add(map);
          locations.push([map, ...(getLcMapMeta(map)?.aliases ?? []), area, difficulty]);
        };
        if (category === "猎场怪物") {
          for (const row of (data.appearances ?? []) as MonsterAppearance[]) {
            for (const { value, label } of BOSS_DIFFICULTIES) {
              if (hasMonsterAppearance(row, value)) addLocation(row.map, row.area, label);
            }
          }
        } else if (category === "首领") {
          for (const row of getBossStages(fileName)) {
            for (const { value, label } of BOSS_DIFFICULTIES) {
              if (row.values[value]) addLocation(row.map, row.area, label);
            }
          }
        } else {
          for (const map of maps) locations.push([map]);
        }
        const id = data.monster_id ? String(data.monster_id) : undefined;
        keywords.push(category, kind, category === "塔防敌人" ? "塔防" : "猎场");
        if (category === "首领") keywords.push(...bossStageIds(fileName).map(String), ...(data.phaseNames ?? []));
        if (id) keywords.push(id);
        subtitle = joinSubtitle([
          category === "首领" ? data.nickname : kind,
          maps.size > 2 ? `${[...maps][0]}等 ${maps.size} 图` : [...maps].join("、"),
          id,
        ]);
      }

      if (category === "陷阱") {
        const trap = resolveTrap({ ...data, slug: fileName });
        keywords.push("塔防", trap.position);
        if (trap.profile) keywords.push(trap.profile.role, trap.profile.basis);
        subtitle = joinSubtitle([trap.position, trap.profile?.role, trap.area.replace("x", "×")]);
      }

      // 添加文件名作为关键词
      keywords.push(fileName);

      // 添加 title
      if (data.title) {
        keywords.push(data.title);
      }

      // 添加 nickname（陷阱、敌人等有此字段）
      if (data.nickname) {
        keywords.push(data.nickname);
      }

      // 添加自定义 keywords 字段
      if (data.keywords) {
        if (Array.isArray(data.keywords)) {
          keywords.push(...data.keywords);
        } else if (typeof data.keywords === "string") {
          keywords.push(data.keywords);
        }
      }

      // 添加 tags（武器有此字段）
      if (data.tags && Array.isArray(data.tags)) {
        keywords.push(...data.tags);
      }

      // 添加 weapon_type
      if (data.weapon_type) {
        keywords.push(data.weapon_type);
      }

      // 添加 element
      if (data.element) {
        keywords.push(data.element);
      }

      // 添加 rarity
      if (data.rarity) {
        keywords.push(data.rarity);
      }

      // 添加 tag（文章有此字段）
      if (data.tag) {
        if (Array.isArray(data.tag)) {
          keywords.push(...data.tag);
        } else {
          keywords.push(data.tag);
        }
      }

      if (slug.startsWith("builds/")) {
        keywords.push(...getBuildGuideSearchKeywords(data));
      }

      // 生成拼音索引（全拼和首字母）
      const title = String(data.title || fileName);
      const uniqueKeywords = [...new Set(keywords.filter(Boolean).map(String))];
      const buildWeapons = data.weapons as { primary?: unknown } | undefined;
      if (slug.startsWith("builds/")) {
        subtitle = joinSubtitle([
          typeof buildWeapons?.primary === "string" ? buildWeapons.primary : undefined,
          typeof data.source === "string" ? data.source : undefined,
        ]);
      } else if (category === "文章") {
        const firstTag = Array.isArray(data.tag)
          ? data.tag[0]
          : typeof data.tag === "string"
            ? data.tag
            : undefined;
        subtitle = joinSubtitle([firstTag ? String(firstTag) : undefined]);
      } else if (!subtitle) {
        subtitle = joinSubtitle([
          typeof data.nickname === "string" && data.nickname !== title ? data.nickname : undefined,
        ]);
      }

      let icon: string | undefined;
      if (typeof data.icon === "string") {
        icon = resolvePublicIcon(data.icon);
      } else if (typeof data.image === "string") {
        icon = resolvePublicIcon(data.image);
      } else if (category === "首领") {
        icon = resolvePublicIcon(`/icons/enemies/lc/boss/${fileName}.png`);
      } else if (category === "陷阱") {
        icon = resolvePublicIcon(`/icons/traps/${fileName}.png`);
      } else if (category === "塔防敌人") {
        icon = resolveFirstPublicIcon([
          `/icons/enemies/td/boss/${fileName}.png`,
          `/icons/enemies/td/elite/${fileName}.png`,
          `/icons/enemies/td/normal/${fileName}.png`,
        ]);
      }

      results.push({
        title,
        slug,
        path: urlPath,
        category,
        ...(subtitle ? { subtitle } : {}),
        ...(icon ? { icon } : {}),
        ...searchFields(title, uniqueKeywords, locations),
      });
    }
  }

  return results;
}

function cleanSearchText(value: string): string {
  return value
    .replace(/<[^>]+>/g, "")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function joinSubtitle(parts: readonly (string | null | undefined)[]): string | undefined {
  const uniqueParts: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    const cleaned = cleanSearchText(part);
    if (!cleaned || TEMPLATE_PATTERN.test(cleaned)) continue;
    if (!uniqueParts.includes(cleaned)) uniqueParts.push(cleaned);
  }
  return uniqueParts.length > 0 ? uniqueParts.join(" ") : undefined;
}

function appendPinyinForText(
  values: Set<string>,
  rawText: string,
  maxLength: number,
  skipSentences = false,
) {
  const text = cleanSearchText(rawText);
  if (
    !text ||
    text.length > maxLength ||
    TEMPLATE_PATTERN.test(text) ||
    !CJK_PATTERN.test(text) ||
    (skipSentences && SENTENCE_PUNCTUATION_PATTERN.test(text))
  ) {
    return;
  }
  const full = pinyin(text, { toneType: "none", type: "array" })
    .join("")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (full) values.add(full);
  const initials = pinyin(text, {
    pattern: "first",
    toneType: "none",
    type: "array",
  })
    .join("")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (initials) values.add(initials);
}

function buildPinyin(
  texts: readonly string[],
  alwaysInclude: readonly string[] = [],
): string[] {
  const values = new Set<string>();
  for (const text of alwaysInclude) {
    appendPinyinForText(values, text, MAX_PINYIN_TITLE_LENGTH, false);
  }
  for (const text of texts) {
    appendPinyinForText(values, text, MAX_PINYIN_KEYWORD_LENGTH, true);
  }
  return [...values];
}

// 出场记录和掉落来源共用词表，避免给每个难度重复写入地图、区域及其拼音。
function searchFields(title: string, base: string[], locations: string[][]) {
  if (!locations.length) return { keywords: base, pinyin: buildPinyin(base, [title]) };
  const rows = locations.map(row => row.filter(word => word && word !== UNCONFIRMED_AREA));
  const locationWords = new Set(rows.flat());
  const keywords = [...new Set([...base, ...locationWords])];
  const pinyin = buildPinyin(keywords, [title]);
  const ids = new Map([...keywords, ...pinyin].map((word, index) => [word, index]));
  const refs = new Map([...locationWords].map(word => [
    word, [word, ...buildPinyin([word])].map(term => ids.get(term)!),
  ]));
  return { keywords, pinyin, locations: rows.map(row => row.flatMap(word => refs.get(word)!)) };
}

export function createPerkSearchItem(
  perk: Perk,
  metadata: Record<string, unknown> = {},
): SearchItem {
  const activePreview = getActivePreview();
  const label = isPreviewSeason(perk.season)
    ? activePreview && perk.season === getPreviewSeasonKey(activePreview) ? activePreview.label : perk.season
    : undefined;
  const rarityLabel =
    typeof perk.rarity === "number" ? RARITY_NUM_MAP[perk.rarity] : perk.rarity;
  const extraKeywords = [metadata.keywords, metadata.tag, metadata.tags]
    .flatMap((value) => Array.isArray(value) ? value : [value])
    .filter((value): value is string => typeof value === "string");
  const cleanedDescription = perk.description ? cleanSearchText(perk.description) : "";
  const keywords = [...new Set([
    perk.name,
    perk.id,
    perk.itemId,
    `${perk.slot}号槽位`,
    String(perk.rarity),
    ...(rarityLabel ? [rarityLabel] : []),
    ...(cleanedDescription ? [cleanedDescription] : []),
    ...(perk.weaponNames ?? []),
    ...extraKeywords,
    ...(label ? [label, "预览"] : []),
  ].filter(Boolean))];
  const subtitle = perk.weaponNames?.length
    ? `专插 ${perk.weaponNames.join(" / ")}`
    : `${perk.slot}号`;
  const icon = perk.icon ? resolvePublicIcon(`/icons/perks/${perk.icon}.png`) : undefined;
  return {
    title: label ? `${perk.name} · ${label}` : perk.name,
    slug: `perks/${perk.slug}`,
    path: `/perks/${perk.slug}`,
    category: "特性",
    ...(subtitle ? { subtitle } : {}),
    ...(icon ? { icon } : {}),
    keywords,
    pinyin: buildPinyin(keywords, [perk.name]),
  };
}

export function createOriginRuneSearchItem(rune: OriginRune): SearchItem {
  const qualityLabel = `${ORIGIN_RUNE_QUALITY_STYLES[rune.quality].label}品质`;
  const kindLabel = rune.category === "special" ? "特殊强化" : "普通强化";
  const tagNames = ORIGIN_RUNE_CATALOG.tags
    .filter((tag) => rune.tagIds.includes(tag.id))
    .map((tag) => tag.name);
  const keywords = [
    rune.id,
    "原点猎场", "原点强化", "强化卡",
    kindLabel,
    qualityLabel,
    cleanSearchText(rune.description),
    ...tagNames,
  ].filter(Boolean);
  const subtitle = joinSubtitle([
    tagNames[0] ?? (rune.category === "special" ? "特殊强化" : undefined),
  ]);
  const icon = resolvePublicIcon(rune.icon);
  return {
    title: rune.name,
    slug: `origin/runes/${rune.id}`,
    path: getOriginRuneHref(rune.id),
    category: "原点强化",
    ...(subtitle ? { subtitle } : {}),
    ...(icon ? { icon } : {}),
    keywords: [...new Set(keywords)],
    pinyin: buildPinyin(keywords, [rune.name]),
  };
}

export function createOverlimitCardSearchItem(card: OverlimitCard, edition?: { basePath: string; label: string }): SearchItem {
  const qualityLabel = OVERLIMIT_QUALITY_LABELS[card.quality];
  const cleanedDescription = cleanSearchText(card.description);
  const tagNames = card.tags.map((tag) => tag.name);
  const keywords = [
    card.id,
    cleanedDescription,
    `${card.quality}品质`,
    ...(qualityLabel ? [qualityLabel] : []),
    ...(card.weight !== undefined ? [`权重${card.weight}`] : []),
    ...(card.slot !== undefined ? [`${card.slot}号槽位`] : []),
    ...card.weaponNames,
    ...tagNames,
    ...(card.effectValues ?? []).flatMap((effect) => [
      effect.label,
      ...effect.stages.flatMap((stage) => [
        stage.condition ?? "",
        stage.value,
      ]),
    ]),
  ].filter(Boolean);
  const subtitle = joinSubtitle([
    card.weaponNames.length ? card.weaponNames.join(" / ") : tagNames[0],
  ]);
  const icon = resolvePublicIcon(card.icon);
  return {
    title: edition ? `${card.name} · ${edition.label}` : card.name,
    slug: `${edition?.basePath.slice(1) ?? "overlimit"}/${card.id}`,
    path: `${edition?.basePath ?? "/overlimit"}/${card.id}`,
    category: "超限卡片",
    ...(subtitle ? { subtitle } : {}),
    ...(icon ? { icon } : {}),
    keywords: [...new Set(keywords)],
    pinyin: buildPinyin(keywords, [card.name]),
  };
}

export function createOverlimitPreviewSearchItems(catalog: OverlimitCatalog): SearchItem[] {
  const basePath = "/overlimit/preview";
  const label = catalog.season.label;
  const cards = catalog.cards.map(card => createOverlimitCardSearchItem(card, { basePath, label }));
  const modules = [
    { id: "cards", title: "超限图鉴", values: catalog.cards.map(card => card.name) },
    ...(catalog.bonds ? [{ id: "bonds", title: "羁绊效果", values: catalog.bonds.flatMap(bond =>
      [bond.name, ...bond.effects.flatMap(effect => [`x${effect.count}`, effect.description])]) }] : []),
    ...(catalog.mapRotation ? [{ id: "map-rotation", title: "地图轮换", values: catalog.mapRotation.periods.flatMap(period =>
      [period.startDate, ...period.maps.flatMap(map => [map.name, ...map.activeBonds])]) }] : []),
    ...(catalog.levels ? [{ id: "levels", title: "等级图鉴", values: ["重抽费用", "升级概率"] }] : []),
  ];
  return [...cards, ...modules.map(module => ({
    title: `${label} ${module.title}`, slug: `overlimit/preview/${module.id}`,
    path: `${basePath}#${module.id}`, category: "超限图鉴",
    subtitle: `${label} 预览`,
    keywords: [label, "预览", ...module.values], pinyin: buildPinyin([label, ...module.values], [`${label} ${module.title}`, module.title]),
  }))];
}

export function createLighthouseSearchItems(): SearchItem[] {
  const catalog = getLighthouseCatalog();
  const cards = catalog.cards.map(card => ({
    ...createOverlimitCardSearchItem(card, { basePath: "/lighthouse", label: "灯塔保卫战" }),
    category: "灯塔保卫战",
  }));
  const modules = [
    { id: "cards", title: "灯塔保卫战图鉴", values: ["灵笼", "S4.5", "新模式", ...catalog.cards.map(card => card.name)] },
    { id: "bonds", title: "灯塔保卫战羁绊", values: (catalog.bonds ?? []).flatMap(bond =>
      [bond.name, ...bond.effects.map(effect => effect.description)]) },
  ];
  return [...cards, ...modules.map(module => ({ title: module.title, slug: `lighthouse/${module.id}`,
    path: `/lighthouse#${module.id}`, category: "灯塔保卫战", keywords: module.values,
    pinyin: buildPinyin(module.values, [module.title]) }))];
}

type StatusEffectSearchDocument = ReturnType<
  typeof getStatusEffectSearchDocuments
>[number];

export function createStatusEffectSearchItem(
  document: StatusEffectSearchDocument,
  icon?: string,
): SearchItem {
  const route =
    document.target === "enemy" ? "enemy-buffs" : "player-buffs";
  const targetLabel = document.target === "enemy" ? "敌方 Debuff" : "玩家 Buff";
  const keywords = [
    String(document.buffId),
    ...document.keywords,
  ].filter(
    (value, index, values) =>
      value.length > 0 && values.indexOf(value) === index,
  );
  const resolvedIcon = resolvePublicIcon(icon);

  return {
    title: document.title,
    slug: `status-effects/${document.target}/${document.buffId}`,
    path: `/posts/${route}?buff=${document.buffId}#status-effect-${document.buffId}`,
    category: "状态效果",
    subtitle: targetLabel,
    ...(resolvedIcon ? { icon: resolvedIcon } : {}),
    keywords,
    pinyin: buildPinyin(keywords, [document.title]),
  };
}

type SummonSearchDocument = ReturnType<typeof getSummonSearchDocuments>[number];

export function createSummonSearchItem(
  document: SummonSearchDocument,
  icon?: string,
): SearchItem {
  const params = new URLSearchParams({ summon: document.summonId });
  if (document.section) params.set("section", document.section);
  const anchor = document.section
    ? `summon-${document.summonId}-${document.section}`
    : `summon-${document.summonId}`;
  const keywords = [
    "召唤物",
    document.summonId,
    ...document.keywords,
  ].filter(
    (value, index, values) => value.length > 0 && values.indexOf(value) === index,
  );
  const resolvedIcon = resolvePublicIcon(icon);
  return {
    title: document.title,
    slug: document.section
      ? `summons/${document.summonId}/mechanics/${document.section}`
      : `summons/${document.summonId}`,
    path: `/posts/summons?${params.toString()}#${anchor}`,
    category: "召唤物",
    ...(resolvedIcon ? { icon: resolvedIcon } : {}),
    keywords,
    pinyin: buildPinyin(keywords, [document.title]),
  };
}

type SeasonTalentSearchDocument = {
  season: "s0" | "s1" | "s2" | "s3" | "s4";
  tree: string;
  treeName: string;
  id: string;
  title: string;
  kind: "node" | "passive";
  icon?: string;
  keywords: string[];
};

export function createSeasonTalentSearchItem(
  document: SeasonTalentSearchDocument,
): SearchItem {
  const queryKey = document.kind === "node" ? "node" : "passive";
  const anchor =
    document.season !== "s3"
      ? `season-talent-${queryKey}-${document.id}`
      : `multiplier-provider-${queryKey}-${document.id}`;
  const seasonLabel = document.season.toUpperCase();
  const keywords = [
    seasonLabel,
    "赛季天赋",
    document.treeName,
    document.id,
    ...document.keywords,
  ].filter(
    (value, index, values) =>
      value.length > 0 && values.indexOf(value) === index,
  );
  const resolvedIcon = resolvePublicIcon(document.icon);
  return {
    title: document.title,
    slug: `season-talents/${document.season}/${document.tree}/${queryKey}/${document.id}`,
    path: `/guides/season-talents/${document.season}/${document.tree}?${queryKey}=${document.id}#${anchor}`,
    category: "赛季天赋",
    subtitle: `${seasonLabel} ${document.treeName}`,
    ...(resolvedIcon ? { icon: resolvedIcon } : {}),
    keywords,
    pinyin: buildPinyin(keywords, [document.title]),
  };
}

export function createWeaponSearchItem(weapon: ResolvedWeapon, hasTowerMode = weapon.table === "td"): SearchItem {
  const weaponType = getResolvedFieldValue(weapon.weaponType);
  const element = getResolvedFieldValue(weapon.element);
  const rarity = getResolvedFieldValue(weapon.rarity);
  const hunter = weapon.table === "lc";
  const towerPath = `/weapons/td/${weapon.slug}`;
  const keywords = [
    weapon.slug,
    weapon.title,
    weapon.nickname,
    ...weapon.keywords,
    ...weapon.tags,
    weaponType,
    element,
    rarity,
  ].filter((value): value is string => typeof value === "string" && value.length > 0);
  const subtitle = joinSubtitle([hunter ? undefined : "塔防", weaponType, element]);
  const icon = resolvePublicIcon(`/icons/weapons/normal/${weapon.slug}.png`);
  return {
    title: weapon.title,
    slug: hunter ? `weapons/${weapon.slug}` : towerPath.slice(1),
    path: hunter ? `/weapons/${weapon.slug}` : towerPath,
    ...(hasTowerMode ? { towerPath } : {}),
    category: "武器",
    ...(subtitle ? { subtitle } : {}),
    ...(icon ? { icon } : {}),
    keywords: [...new Set(keywords)],
    pinyin: buildPinyin(keywords, [weapon.title]),
  };
}

function modeSearchItems() {
  const items: SearchItem[] = [];
  function add(category: "猎场竞速" | "时空追猎", hash: string, title: string, subtitle: string, terms: string[], image?: string) {
    const route = category === "猎场竞速" ? "hunting-speedrun" : "time-hunt";
    const icon = resolvePublicIcon(image);
    items.push({
      title, subtitle, category, ...(icon ? { icon } : {}),
      ...(!hash ? { exactAliases: [category, ...buildPinyin([category])] } : {}),
      slug: hash ? `${route}/${hash}` : route,
      path: hash ? `/${route}#${hash}` : `/${route}`,
      ...searchFields(title, [...new Set([category, title, subtitle, ...terms])], []),
    });
  }
  add("猎场竞速", "", "猎场竞速图鉴", "竞速卡片", ["玩法", "卡牌", "增益", "减益", HUNTING_SPEEDRUN_SEASON.season]);
  add("猎场竞速", "props", "战术道具", "道具权重", ["领先", "落后", "抽取"]);
  add("猎场竞速", "season", "赛段资料", HUNTING_SPEEDRUN_SEASON.season,
    ["段位积分", "抽卡规则", "竞速地图", ...HUNTING_SPEEDRUN_SEASON.maps.map(map => map.name), ...HUNTING_SPEEDRUN_SEASON.ranks.map(rank => rank.name)]);
  for (const prop of HUNTING_SPEEDRUN_TACTICAL_PROPS) {
    add("猎场竞速", `prop-${prop.id}`, prop.name, "战术道具", [prop.description], prop.icon);
  }
  add("时空追猎", "", "时空追猎图鉴", "战术支援", ["玩法", "时空猎场", "战术技能", "战术金币"]);
  add("时空追猎", "treasures", "时空追猎宝藏", "品质对比", ["普通", "高级", "尖端"]);
  add("时空追猎", "maps", "时空追猎地图任务", "难度词缀与掉落", ["探索", "挑战"]);
  for (const skill of TIME_HUNT_SKILLS) {
    add("时空追猎", `skill-${skill.id}`, skill.name, skill.group, ["战术支援", String(skill.id), skill.effect], skill.icon);
  }
  for (const t of TIME_HUNT_TREASURES) {
    add("时空追猎", `treasure-${t.id}`, t.name, `宝藏 · ${t.target}`, [
      "宝藏", t.group, ...TIME_HUNT_SKILLS.filter(skill => t.skillIds.includes(skill.id)).map(skill => skill.name),
      ...t.tiers.flatMap(tier => [String(tier.id), ["", "普通", "高级", "尖端"][tier.quality], tier.effect]),
    ]);
  }
  for (const map of TIME_HUNT_MAPS) {
    add("时空追猎", `map-${map.id}`, map.name, "地图任务", [
      map.alias, map.goal, ...map.tasks.map(task => task.name), ...map.difficulties.flatMap(d => d.affixes),
    ], map.image ?? undefined);
  }
  return items;
}

export function generateSearchIndex(
  weapons: readonly ResolvedWeapon[],
  collections: Awaited<ReturnType<typeof getCollections>>,
) {
  publicAssetCache.clear();

  const items = scanDirectory(baseDir);
  const dropTerms = [...new Set(collections.drops.flatMap(item => item.sources?.flatMap(dropSourceTerms) ?? []))].filter(Boolean);
  for (const kind of Object.keys(catalogs) as CatalogKind[]) {
    const { title, route, category, hint } = catalogs[kind];
    const keywords = [category, ...hint.split("、")];
    items.push({
      title, slug: route.slice(1), path: route, category, keywords,
      pinyin: buildPinyin(keywords, [title]),
    });
    for (const item of collections[kind]) {
      // 保留礼包等独立获取途径，文案中的地图和难度不能作为结算证据。
      const terms = item.sources ? itemKeywords({
        ...item, sources: [], access: item.access.filter(text => !dropTerms.some(term => text.includes(term))),
      }) : itemKeywords(item);
      const locations = item.sources?.map(dropSourceTerms) ?? [];
      items.push({
        title: item.name, slug: `${route.slice(1)}/${item.id}`, path: itemHref(kind, item.id), category,
        icon: resolvePublicIcon(item.image), subtitle: joinSubtitle([itemGroup(item), item.rarity]),
        ...searchFields(item.name, terms, locations),
      });
    }
  }
  const recordKeywords = ["战绩面板", "反重力", "历史战绩", "对局详情", "地图分布", "每日简报", "战绩周报", "配装计划", "综合分", "猎场积分", "导入战绩"];
  items.push({
    title: "战绩面板", slug: "records", path: "/records", category: "工具",
    keywords: recordKeywords, pinyin: buildPinyin(recordKeywords, ["战绩面板"]),
  });
  for (const { title, slug, category, keywords } of [
    { title: "塔防图鉴", slug: "tower-defense", category: "塔防图鉴",
      keywords: ["塔防", "塔防陷阱", "塔防敌人"] },
    { title: "陷阱图鉴", slug: "traps", category: "陷阱",
      keywords: ["塔防陷阱", "陷阱列表", "造价", "摆放位置"] },
    { title: "塔防挑战科技树", slug: "tower-defense/tech", category: "工具",
      keywords: ["塔防", "挑战", "科技树", "天赋", "加点", ...new Set(towerTech.nodes.map(n => n.name))] },
    { title: "陷阱 DPS 对比", slug: "tower-defense/compare", category: "工具",
      keywords: ["塔防", "陷阱", "DPS", "伤害", "计算器", "对比", "金币效率"] },
  ]) {
    items.push({ title, slug, path: `/${slug}`, category, keywords, pinyin: buildPinyin(keywords, [title]) });
  }
  const release = getReleasePreview();
  if (release) {
    const addPreview = (title: string, route: string, keywords: string[], category = release.label) => items.push({
      title, slug: route.slice(1), path: route, category, keywords: [release.label, ...keywords], pinyin: buildPinyin(keywords, [title]),
    });
    addPreview(`${release.label}与平衡调整`, release.href, ["S4.5", "平衡调整", "新武器", "新插件"]);
  }
  items.push(...getAllPublishedPerks().map((perk) =>
    createPerkSearchItem(perk, getPerkDocument(perk.slug).metadata)));
  const perkPreview = getPerkPreviewCatalog();
  if (perkPreview) {
    const title = `${perkPreview.season.label} 插件图鉴`;
    const keywords = [perkPreview.season.label, "插件", "特性", "预览"];
    items.push({ title, slug: "perks/preview", path: "/perks/preview", category: "特性", keywords, pinyin: buildPinyin(keywords, [title]) });
  }
  const damageSourceKeywords = [
    "伤害来源",
    "射击伤害",
    "原子伤害",
    "WeaponDamage",
    "WeaponExplosionDamage",
    "SettlementType",
    "增伤范围",
    "游戏乘区 Part 2",
  ];
  items.push({
    title: "伤害来源分类",
    slug: "multiplier?part=damage-sources",
    path: "/multiplier?part=damage-sources",
    category: "攻略机制",
    keywords: damageSourceKeywords,
    pinyin: buildPinyin(damageSourceKeywords, ["伤害来源分类"]),
  });
  const statusEffectIcons = new Map<number, string>();
  for (const target of ["enemy", "player"] as const) {
    for (const entry of getStatusEffectCatalog(target).entries) {
      if (entry.icon && !statusEffectIcons.has(entry.buffId)) {
        statusEffectIcons.set(entry.buffId, entry.icon);
      }
    }
  }
  const summonIcons = new Map<string, string>();
  const summonRaw = summonData as {
    summons: Array<{ id: string; icon?: string; mechanics?: Array<{ id: string; icon?: string }> }>;
  };
  for (const summon of summonRaw.summons) {
    if (summon.icon) summonIcons.set(summon.id, summon.icon);
    for (const mechanic of summon.mechanics ?? []) {
      if (mechanic.icon) summonIcons.set(`${summon.id}:${mechanic.id}`, mechanic.icon);
    }
  }

  const hunterSlugs = new Set(weapons.filter(w => w.table === "lc").map(w => w.slug));
  const towerSlugs = new Set(weapons.filter(w => w.table === "td").map(w => w.slug));
  for (const weapon of weapons) {
    if (weapon.table === "td" && hunterSlugs.has(weapon.slug)) continue;
    items.push(createWeaponSearchItem(weapon, towerSlugs.has(weapon.slug)));
  }
  items.push(
    ...getStatusEffectSearchDocuments().map((doc) =>
      createStatusEffectSearchItem(doc, statusEffectIcons.get(doc.buffId)),
    ),
  );
  items.push(
    ...getSummonSearchDocuments().map((doc) =>
      createSummonSearchItem(
        doc,
        doc.section
          ? summonIcons.get(`${doc.summonId}:${doc.section}`) ?? summonIcons.get(doc.summonId)
          : summonIcons.get(doc.summonId),
      ),
    ),
  );
  for (const [title, slug, ...aliases] of [
    ["敌人图鉴", "enemies", "全部敌人", "敌人", "怪物"],
    ["猎场首领", "bosses", "首领图鉴", "Boss"],
    ["猎场怪物", "enemies/lc/monsters", "小怪", "精英", "队长", "怪物血量"],
    ["塔防敌人", "enemies/td", "塔防怪物", "塔防首领"],
    ["靶场", "enemies/lc/shooting-range", "生命", "护盾", "变异丧尸男", "冲锋工程师", "衣之枢"],
  ]) {
    const keywords = [title, "敌人图鉴", ...aliases];
    items.push({ title, slug, path: `/${slug}`, category: "敌人图鉴", keywords, pinyin: buildPinyin(keywords, [title]) });
  }
  const s3TalentSlugs = ["iron-fist", "zero", "grappling-hook"];
  for (const season of ["s0", "s1"] as const) {
    for (const tree of getLegacyTalentCatalog(season)) {
      const keywords = [season.toUpperCase(), "赛季天赋", tree.name, tree.subtitle];
      items.push({ title: `${tree.name}天赋树（${season.toUpperCase()}）`, slug: `season-talents/${season}/${tree.id}`, path: `/guides/season-talents/${season}/${tree.id}`, category: "赛季天赋", subtitle: joinSubtitle([season.toUpperCase(), tree.subtitle]), keywords, pinyin: buildPinyin(keywords, [`${tree.name}天赋树`]) });
      for (const node of tree.nodes) items.push(createSeasonTalentSearchItem({ season, tree: tree.id, treeName: tree.name, id: node.id, title: node.name, kind: "node", keywords: node.levels.map(level => level.description) }));
    }
  }
  for (const id of S2_TALENT_IDS) {
    const tree = getS2TalentTree(id)!;
    const keywords = ["S2", "赛季天赋", tree.name, tree.subtitle, tree.applicableWeapons];
    items.push({ title: `${tree.name}天赋树（S2）`, slug: `season-talents/s2/${id}`, path: `/guides/season-talents/s2/${id}`, category: "赛季天赋", subtitle: joinSubtitle(["S2", tree.subtitle]), keywords, pinyin: buildPinyin(keywords, [`${tree.name}天赋树`]) });
    for (const node of tree.nodes) items.push(createSeasonTalentSearchItem({ season: "s2", tree: id, treeName: tree.name, id: node.id, title: node.name, kind: "node", keywords: node.descriptions }));
    for (const passive of tree.passives) items.push(createSeasonTalentSearchItem({ season: "s2", tree: id, treeName: tree.name, id: passive.id, title: passive.name, kind: "passive", keywords: [passive.description] }));
  }
  for (const slug of s3TalentSlugs) {
    const talentFile = path.join(baseDir, "season-talents", "s3", `${slug}.json`);
    if (!fs.existsSync(talentFile)) continue;

    const talent = JSON.parse(fs.readFileSync(talentFile, "utf-8")) as {
      id: string;
      name: string;
      subtitle: string;
      applicableWeapons: string[];
      nodes: Array<{ id: string; name: string; icon?: string; descriptions: string[] }>;
    };
    const keywords = [
      "S3",
      "赛季天赋",
      ...(talent.id === "iron-fist" ? ["铁拳狂战"] : []),
      talent.subtitle,
      ...talent.applicableWeapons,
      ...talent.nodes.map((node) => node.name),
      ...talent.nodes.flatMap((node) => node.descriptions),
    ];

    items.push({
      title: `${talent.name}天赋树（S3）`,
      slug: `season-talents/s3/${slug}`,
      path: `/guides/season-talents/s3/${slug}`,
      category: "赛季天赋",
      subtitle: joinSubtitle(["S3", talent.subtitle]),
      keywords: [...new Set(keywords)],
      pinyin: buildPinyin(keywords, [talent.name, `${talent.name}天赋树`]),
    });

    items.push(
      ...talent.nodes.map((node) =>
        createSeasonTalentSearchItem({
          season: "s3",
          tree: slug,
          treeName: talent.name,
          id: node.id,
          title: node.name,
          kind: "node",
          icon: node.icon,
          keywords: [
            talent.subtitle,
            ...talent.applicableWeapons,
            ...node.descriptions.map((description) =>
              description.replace(/<[^>]+>/g, ""),
            ),
          ],
        }),
      ),
    );
  }


  const s3PassivesFile = path.join(baseDir, "season-talents", "s3", "passives.json");
  if (fs.existsSync(s3PassivesFile)) {
    const passiveData = JSON.parse(fs.readFileSync(s3PassivesFile, "utf-8")) as {
      passives: Array<{
        id: string;
        name: string;
        icon?: string;
        unlockLevel: number;
        tags: string[];
        description: string;
      }>;
    };
    items.push(
      ...passiveData.passives.map((passive) =>
        createSeasonTalentSearchItem({
          season: "s3",
          tree: "zero",
          treeName: "零点",
          id: passive.id,
          title: passive.name,
          kind: "passive",
          icon: passive.icon,
          keywords: [
            `等级 ${passive.unlockLevel}`,
            ...passive.tags,
            passive.description.replace(/<[^>]+>/g, ""),
          ],
        }),
      ),
    );
  }

  const s4TalentSlugs = [
    "rift-focus",
    "dual-star",
    "matrix-symbiosis",
    "black-hole",
  ] as const;
  const s4PassivesFile = path.join(
    baseDir,
    "season-talents",
    "s4",
    "passives.json",
  );
  const s4PassiveData = fs.existsSync(s4PassivesFile)
    ? (JSON.parse(fs.readFileSync(s4PassivesFile, "utf-8")) as {
        draft?: boolean;
        trees: Record<
          string,
          {
            light: Array<{
              id: string;
              name: string;
              icon?: string;
              description: string;
              tags: string[];
            }>;
            dark: Array<{
              id: string;
              name: string;
              icon?: string;
              description: string;
              tags: string[];
            }>;
          }
        >;
      })
    : null;

  for (const slug of s4TalentSlugs) {
    const talentFile = path.join(
      baseDir,
      "season-talents",
      "s4",
      `${slug}.json`,
    );
    if (!fs.existsSync(talentFile)) continue;
    const talent = JSON.parse(fs.readFileSync(talentFile, "utf-8")) as {
      draft?: boolean;
      name: string;
      subtitle: string;
      applicableWeapons: string;
      nodes: Array<{ id: string; name: string; icon?: string; descriptions: string[] }>;
    };
    if (talent.draft === true || s4PassiveData?.draft === true) continue;

    const clean = (value: string) => value.replace(/<[^>]+>/g, "");
    const keywords = [
      "S4",
      "赛季天赋",
      talent.subtitle,
      clean(talent.applicableWeapons),
      ...talent.nodes.map((node) => node.name),
    ];
    const seasonTag = slug === "rift-focus" ? "S4.5" : "S4";
    items.push({
      title: `${talent.name}天赋树（${seasonTag}）`,
      slug: `season-talents/s4/${slug}`,
      path: `/guides/season-talents/s4/${slug}`,
      category: "赛季天赋",
      subtitle: joinSubtitle([seasonTag, talent.subtitle]),
      keywords: [...new Set(keywords)],
      pinyin: buildPinyin(keywords, [talent.name, `${talent.name}天赋树`]),
    });
    items.push(
      ...talent.nodes.map((node) =>
        createSeasonTalentSearchItem({
          season: "s4",
          tree: slug,
          treeName: talent.name,
          id: node.id,
          title: node.name,
          kind: "node",
          icon: node.icon,
          keywords: [
            talent.subtitle,
            clean(talent.applicableWeapons),
            ...node.descriptions.map(clean),
          ],
        }),
      ),
    );

    const treePassives = s4PassiveData?.trees[slug];
    if (!treePassives) continue;
    items.push(
      ...[...treePassives.light, ...treePassives.dark].map((passive) =>
        createSeasonTalentSearchItem({
          season: "s4",
          tree: slug,
          treeName: talent.name,
          id: passive.id,
          title: passive.name,
          kind: "passive",
          icon: passive.icon,
          keywords: [...passive.tags, clean(passive.description)],
        }),
      ),
    );
  }
  const originKeywords = ["原点猎场", "原点图鉴", "强化", "强化图鉴", "特殊强化", "普通强化"];
  items.push({
    title: "强化图鉴",
    slug: "origin/runes",
    path: "/origin#runes",
    category: "原点图鉴",
    keywords: originKeywords,
    pinyin: buildPinyin(originKeywords, ["强化图鉴"]),
  });
  items.push(...ORIGIN_RUNE_CATALOG.runes.map(createOriginRuneSearchItem));

  const affixKeywords = ["原点猎场", "原点图鉴", "词条", "词条图鉴", "武器词条", "特殊词条", "普通词条"];
  items.push({
    title: "词条图鉴",
    slug: "origin/affixes",
    path: "/origin#affixes",
    category: "原点图鉴",
    keywords: affixKeywords,
    pinyin: buildPinyin(affixKeywords, ["词条图鉴"]),
  });

  const talentKeywords = ["原点猎场", "原点天赋", "天赋树", "战斗", "幸运", "技巧", "终极天赋", "强化预载"];
  items.push({
    title: "原点天赋",
    slug: "origin/talents",
    path: "/origin#talents",
    category: "原点图鉴",
    keywords: talentKeywords,
    pinyin: buildPinyin(talentKeywords, ["原点天赋"]),
  });

  items.push(...modeSearchItems());
  const survivalKeywords = ["生存战", "生存战图鉴", "时空猎场", "战术技能", "终极进化"];
  items.push({
    title: "生存战图鉴",
    slug: "survival",
    path: "/survival",
    category: "生存战图鉴",
    keywords: survivalKeywords,
    pinyin: buildPinyin(survivalKeywords, ["生存战图鉴"]),
  });
  const survivalEntries = [
    ...SURVIVAL_CODEX.skills.map((skill) => ({ kind: "skill", kindLabel: "战术技能", id: skill.id, name: skill.name, icon: skill.levels[0]?.icon ?? skill.ultimate.icon,
      keywords: [skill.ultimate.name, ...skill.tags.map((tag) => tag.text)] })),
    ...SURVIVAL_CODEX.passives.map((passive) => ({ kind: "passive", kindLabel: "被动", id: passive.id, name: passive.name, icon: passive.levels[0]?.icon,
      keywords: passive.tags.map((tag) => tag.text) })),
    ...SURVIVAL_CODEX.specials.map((special) => ({ kind: "special", kindLabel: "特殊增益", id: special.id, name: special.name, icon: special.node.icon,
      keywords: special.tags.map((tag) => tag.text) })),
  ];
  for (const entry of survivalEntries) {
    const keywords = ["生存战", entry.name, ...entry.keywords];
    const icon = resolvePublicIcon(entry.icon);
    items.push({
      title: entry.name,
      slug: `survival/${entry.kind}-${entry.id}`,
      path: `/survival#${entry.kind}-${entry.id}`,
      category: "生存战图鉴",
      subtitle: entry.kindLabel,
      ...(icon ? { icon } : {}),
      keywords,
      pinyin: buildPinyin(keywords, [entry.name]),
    });
  }

  items.push(...getAllOverlimitCards().map(card => createOverlimitCardSearchItem(card)));
  const overlimitPreview = getOverlimitPreviewCatalog();
  items.push(...createLighthouseSearchItems());
  if (overlimitPreview) items.push(...createOverlimitPreviewSearchItems(overlimitPreview));

  const overlimit = getOverlimitCatalog();
  if (overlimit.levels) {
    const keywords = [
      "超限猎场",
      "升级概率",
      "品质概率",
      "紫卡",
      "金卡",
      "橙卡",
      "4插",
      "4插卡池",
      "4插概率加成",
      "2x",
      "暴击升级",
      "重抽费用",
    ];

    items.push({
      title: "等级图鉴",
      slug: "overlimit/levels",
      path: "/overlimit#levels",
      category: "超限图鉴",
      keywords,
      pinyin: buildPinyin(keywords, ["等级图鉴"]),
    });
  }

  if (overlimit.bonds) {
    const bonds = overlimit.bonds;
    const keywords = [
      "超限猎场",
      "羁绊效果",
      "套装词条",
      ...new Set(bonds.flatMap((bond) => bond.effects.map((effect) => `x${effect.count}`))),
      ...bonds.flatMap((bond) => [
        bond.name,
        ...bond.effects.map((effect) => effect.description),
      ]),
    ];

    items.push({
      title: "羁绊效果",
      slug: "overlimit/bonds",
      path: "/overlimit#bonds",
      category: "超限图鉴",
      keywords,
      pinyin: buildPinyin(keywords, ["羁绊效果"]),
    });
  }

  if (overlimit.mapRotation) {
    const schedule = overlimit.mapRotation;
    const mapNames = new Set<string>();
    const bondNames = new Set<string>();

    for (const period of schedule.periods) {
      for (const map of period.maps) {
        mapNames.add(map.name);
        for (const bond of map.activeBonds) bondNames.add(bond);
      }
    }

    const keywords = [
      `${schedule.season}赛季`,
      "超限猎场",
      "地图羁绊",
      "羁绊档期",
      ...mapNames,
      ...bondNames,
    ];

    items.push({
      title: "地图轮换",
      slug: "overlimit/map-rotation",
      path: "/overlimit#map-rotation",
      category: "超限图鉴",
      keywords,
      pinyin: buildPinyin(keywords, ["地图轮换"]),
    });
  }

  // 按分类排序
  items.sort((a, b) => {
    if (a.category !== b.category) {
      return a.category.localeCompare(b.category, "zh-CN");
    }
    return a.title.localeCompare(b.title, "zh-CN");
  });

  return items.map((item) => ({
    title: item.title,
    path: item.path,
    category: item.category,
    ...(item.subtitle ? { subtitle: item.subtitle } : {}),
    ...(item.icon ? { icon: item.icon } : {}),
    keywords: item.keywords,
    pinyin: item.pinyin,
    ...(item.exactAliases ? { exactAliases: item.exactAliases } : {}),
    ...(item.locations ? { locations: item.locations } : {}),
    ...(item.towerPath ? { towerPath: item.towerPath } : {}),
  }));
}

export interface WeaponStat {
  title: string;
  use_type: string | null;
  weapon_type: string | null;
  element: string | null;
  rarity: string | null;
  damage_base: number | null;
  weakness_multiplier: number | null;
  rpm: number | null;
  magazine: number | null;
  reload_time: number | null;
  enable_critical: boolean | null;
  game_mode: "lc";
  pinyin: string[];
}

export function createWeaponStat(weapon: ResolvedWeapon): WeaponStat | null {
  if (weapon.table !== "lc") {
    throw new Error(
      `weapon-stats only accepts LC ResolvedWeapon: ${weapon.slug}`,
    );
  }
  if (weapon.useType === "近战武器") return null;
  const source = getMainDamageSource(weapon);
  return {
    title: weapon.title,
    use_type: weapon.useType ?? null,
    weapon_type: getResolvedFieldValue(weapon.weaponType) ?? null,
    element: getResolvedFieldValue(weapon.element) ?? null,
    rarity: getResolvedFieldValue(weapon.rarity) ?? null,
    damage_base: source
      ? (getResolvedFieldValue(source.damage.base) ?? null)
      : null,
    weakness_multiplier: source
      ? (getResolvedFieldValue(source.weaknessMultiplier) ?? null)
      : null,
    rpm: source ? (getResolvedFieldValue(source.fire.rpm) ?? null) : null,
    magazine: getResolvedFieldValue(weapon.magazine) ?? null,
    reload_time: getFullReloadTime(weapon.changeClip) ?? null,
    enable_critical: source
      ? (getResolvedFieldValue(source.enableCritical) ?? null)
      : null,
    game_mode: "lc",
    pinyin: buildPinyin([weapon.title]),
  };
}

export function buildWeaponStats(
  resolvedWeapons: readonly ResolvedWeapon[],
): WeaponStat[] {
  const weapons = resolvedWeapons.flatMap((weapon) => {
    const stat = createWeaponStat(weapon);
    return stat ? [stat] : [];
  });
  const rarityOrder: Record<string, number> = {
    传说: 3,
    史诗: 2,
    稀有: 1,
  };
  return weapons.sort((left, right) => {
    const rarityDifference =
      (rarityOrder[right.rarity ?? ""] ?? 0) -
      (rarityOrder[left.rarity ?? ""] ?? 0);
    if (rarityDifference !== 0) return rarityDifference;
    const leftUseType = left.use_type === "主武器" ? 0 : 1;
    const rightUseType = right.use_type === "主武器" ? 0 : 1;
    if (leftUseType !== rightUseType) return leftUseType - rightUseType;
    return left.title.localeCompare(right.title, "zh-CN");
  });
}

export async function getSearchItems(hunter?: ResolvedWeapon[]) {
  const modes = await Promise.all([hunter ?? getAllResolvedWeapons("lc"), getAllResolvedWeapons("td")]);
  return generateSearchIndex(modes.flat(), await getCollections(modes));
}

export async function generateIndexes() {
  const hunter = await getAllResolvedWeapons("lc");
  const items = await getSearchItems(hunter);
  const stats = buildWeaponStats(hunter);
  fs.mkdirSync(publicDir, { recursive: true });
  writeGenerated(path.join(publicDir, "search-index.json"), JSON.stringify(items));
  writeGenerated(path.join(publicDir, "weapon-stats.json"), JSON.stringify(stats, null, 2));
  console.log(`Generated ${items.length} search entries and ${stats.length} weapon stats.`);
}

const entryPath = process.argv[1];
if (
  entryPath &&
  import.meta.url === pathToFileURL(path.resolve(entryPath)).href
) {
  void generateIndexes().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
