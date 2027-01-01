import { RARITY_OPTIONS, TRAP_POSITIONS } from "@/constants/common";
import { getLcMapMeta } from "./lc-maps";
import type { ElementType, TrapType, WeaponType } from "@/types";
import { compareWeaponOrder, matchesWeapon, type CatalogSlot, type WeaponClassification } from "./weapon-catalog";

export const collectionQualities = ["至臻", "超凡", ...RARITY_OPTIONS.map(option => option.type)];

export const catalogs = {
  characters: { title: "角色图鉴", route: "/characters", category: "角色", hint: "角色、外观、系列、获取途径" },
  skins: { title: "武器涂装图鉴", route: "/weapons/skins", category: "武器涂装", hint: "武器、涂装、系列、获取途径" },
  trapSkins: { title: "陷阱涂装图鉴", route: "/traps/skins", category: "陷阱涂装", hint: "陷阱、涂装、系列、获取途径" },
  drops: { title: "掉落物图鉴", route: "/drops", category: "掉落物", hint: "物品、地图、首领、难度" },
};

export type CatalogKind = keyof typeof catalogs;
export type DropSource = { map: string; boss: string; difficulty: string; historical?: boolean };

export interface CollectionItem extends WeaponClassification {
  id: string;
  name: string;
  rarity: string;
  image: string;
  access: string[];
  description: string;
  story?: string;
  tags?: string[];
  series?: string;
  character?: string;
  original?: boolean;
  weapon?: string;
  trap?: string;
  position?: TrapType;
  baseImage?: string;
  category?: string;
  sources?: DropSource[];
  links: { href: string; label: string }[];
}

export function itemHref(kind: CatalogKind, id: string) {
  return `${catalogs[kind].route}?item=${encodeURIComponent(id)}`;
}

export const emptyFilters = {
  query: "", group: "", access: "", series: "", map: "", boss: "", difficulty: "", entrance: "",
  rarities: new Set<string>(), tags: new Set<string>(), categories: new Set<string>(),
  slots: new Set<CatalogSlot>(), weaponTypes: new Set<WeaponType>(), elements: new Set<ElementType>(), positions: new Set<TrapType>(),
};
export type CatalogFilters = typeof emptyFilters;

export function itemGroup(item: CollectionItem) {
  return item.character || item.weapon || item.trap || item.category || "";
}

// 两套模型各有独立物品 ID，但每对是同一款至臻角色的可切换形态。
// 不按角色名或品质泛化合并，避免将今后独立出售的至臻外观误归为一款。
const ultimateForms: Record<string, string> = {
  "10002000044": "10002000044", "10002010044": "10002000044",
  "10001000048": "10001000048", "10001010048": "10001000048",
};

export function appearanceKey(item: CollectionItem) {
  return (item.character && item.rarity === "至臻" && ultimateForms[item.id]) || item.id;
}

// 在卡片层合并，保留完整记录、搜索索引和已有 ?item= 链接。
// 如果筛选只命中某个形态，卡片优先打开该形态，而详情仍可切换另一形态。
export function groupAppearances(items: CollectionItem[], matches = items) {
  const matched = new Set(matches.map(item => item.id));
  return groupItems(items, appearanceKey).flatMap(forms => {
    const key = appearanceKey(forms[0]);
    const primary = forms.find(item => item.id === key) ?? forms[0];
    const cover = matched.has(primary.id) ? primary : forms.find(item => matched.has(item.id));
    return cover ? [{ key, cover, forms: [primary, ...forms.filter(item => item !== primary)] }] : [];
  });
}

function qualityRank(item: CollectionItem) {
  const rank = collectionQualities.indexOf(item.rarity);
  return rank === -1 ? collectionQualities.length : rank;
}

function positionRank(item: CollectionItem) {
  return item.position ? TRAP_POSITIONS.indexOf(item.position) : TRAP_POSITIONS.length;
}

// 以涂装自身的品质排序，武器类型和名称顺序与武器图鉴一致。
export function orderByEquipment(items: CollectionItem[]) {
  return [...items].sort((a, b) => {
    if (a.trap && b.trap) {
      return qualityRank(a) - qualityRank(b) || positionRank(a) - positionRank(b) || a.trap.localeCompare(b.trap, "zh-CN");
    }
    return compareWeaponOrder(
      { rarity: a.rarity, weaponType: a.weaponType, title: a.weapon ?? "" },
      { rarity: b.rarity, weaponType: b.weaponType, title: b.weapon ?? "" },
    );
  });
}

function groupItems(items: CollectionItem[], keyOf: (item: CollectionItem) => string) {
  const groups = new Map<string, CollectionItem[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return [...groups.values()];
}

// 只用于排列，不把同名涂装推断成新的官方标签或掉落关联。
function seriesKey(item: CollectionItem) {
  if (item.series) return item.series;
  const tag = item.tags?.find(value => value.endsWith("联动")) ?? item.tags?.[0];
  if (tag) return tag;
  if (item.weapon || item.category === "陷阱涂装") return item.name.split("-").at(-1);
  if (item.category === "角色饰品") return item.name.split("·")[0];
  if (item.category === "收藏卡牌") return item.sources?.[0]?.map;
  return item.character ?? item.category;
}

export function orderBySeries(items: CollectionItem[]) {
  return groupItems(items, item => `${item.rarity}/${item.category ?? ""}/${seriesKey(item)}`)
    .sort(([a], [b]) => qualityRank(a) - qualityRank(b)).flat();
}

export function itemKeywords(item: CollectionItem) {
  return [...new Set([
    item.weapon ? "武器" : item.trap ? "陷阱" : "",
    itemGroup(item), item.rarity, item.series ?? "", item.slot ?? "", item.weaponType ?? "", item.element ?? "",
    item.position ?? "", ...(item.tags ?? []), ...item.access,
    ...(item.sources ?? []).flatMap(s => [s.map, s.boss, s.difficulty, s.historical ? "历史" : ""]),
  ].filter(Boolean))];
}

function normalize(text: string) {
  return text.normalize("NFKC").toLowerCase().replaceAll("×", "x");
}

export function dropSourceTerms(source: DropSource) {
  const aliases = getLcMapMeta(normalize(source.map))?.aliases ?? [];
  return [source.map, ...aliases, source.boss, source.difficulty, source.historical ? "历史入口" : "常规入口"];
}

export function matchingSources(sources: DropSource[], filters: CatalogFilters, words: string[] = []) {
  const { map, boss, difficulty, entrance } = filters;
  return sources.filter(s => {
    if ((map && s.map !== map) || (boss && s.boss !== boss) || (difficulty && s.difficulty !== difficulty)
      || (entrance && (s.historical ? "历史入口" : "常规入口") !== entrance)) return false;
    if (!words.length) return true;
    const location = normalize(dropSourceTerms(s).join(" "));
    return words.every(word => location.includes(word));
  });
}

export type DropStage = { boss: string; current: string[]; history: string[] };

// 来源已由生成器按入口、地图、难度和首领排序。只有完整结算条件一致才能共用地点说明。
export function groupDrops(items: CollectionItem[]) {
  return groupItems(items, item => JSON.stringify([item.rarity, item.category, item.sources]));
}

// 一张地图只占一个预览位。首领与难度的配对、常规和历史入口仍分别保留。
export function groupSources(sources: DropSource[]) {
  const maps = new Map<string, DropStage[]>();
  for (const { map, boss, difficulty, historical } of sources) {
    let stages = maps.get(map);
    if (!stages) {
      stages = [];
      maps.set(map, stages);
    }
    let stage = stages.find(row => row.boss === boss);
    if (!stage) {
      stage = { boss, current: [], history: [] };
      stages.push(stage);
    }
    const levels = historical ? stage.history : stage.current;
    if (!levels.includes(difficulty)) levels.push(difficulty);
  }
  return Array.from(maps, ([map, stages]) => ({ map, stages }));
}

export function filterCollection(items: CollectionItem[], filters: CatalogFilters) {
  const words = normalize(filters.query).split(/\s+/).filter(Boolean);
  const { rarities, group, tags, categories, access, series } = filters;
  return items.flatMap(item => {
    if (rarities.size && !rarities.has(item.rarity)) return [];
    if (!matchesWeapon(item, filters)) return [];
    if (filters.positions.size && (!item.position || !filters.positions.has(item.position))) return [];
    if (group && itemGroup(item) !== group) return [];
    if (series && item.series !== series) return [];
    if (tags.size && !item.tags?.some(tag => tags.has(tag))) return [];
    if (categories.size && !categories.has(item.category ?? "")) return [];
    if (access && !item.access.includes(access)) return [];
    // 掉落地点、难度、首领必须在同一行命中，获取文案不能代替来源证据。
    const text = normalize([item.name, itemGroup(item), item.rarity, item.series, item.slot, item.weaponType,
      item.element, item.position, ...(item.tags ?? []),
      ...(!item.sources ? item.access : [])].join(" "));
    const rest = words.filter(word => !text.includes(word));
    if (!item.sources) return rest.length ? [] : [item];
    const sources = matchingSources(item.sources, filters, rest);
    return sources.length ? [{ ...item, sources }] : [];
  });
}

export function filterDropGroups(groups: CollectionItem[][], filters: CatalogFilters) {
  return groups.flatMap(rows => {
    const matches = filterCollection(rows, filters);
    if (!matches.length) return [];
    // 关键词可能命中某件物品的名称，却只命中另一件物品的部分地图。
    return filters.query && matches.length > 1 ? groupDrops(matches) : [matches];
  });
}
