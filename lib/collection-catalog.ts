export const catalogs = {
  characters: { title: "角色图鉴", route: "/characters", category: "角色", hint: "角色、外观、系列、获取途径" },
  skins: { title: "武器涂装图鉴", route: "/weapons/skins", category: "武器涂装", hint: "武器、涂装、系列、获取途径" },
  trapSkins: { title: "陷阱涂装图鉴", route: "/traps/skins", category: "陷阱涂装", hint: "陷阱、涂装、系列、获取途径" },
  drops: { title: "掉落物图鉴", route: "/drops", category: "掉落物", hint: "物品、地图、首领、难度" },
};

export type CatalogKind = keyof typeof catalogs;
export type DropSource = { map: string; boss: string; difficulty: string; historical?: boolean };

export interface CollectionItem {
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
};
export type CatalogFilters = typeof emptyFilters;

export function itemGroup(item: CollectionItem) {
  return item.character || item.weapon || item.trap || item.category || "";
}

export function itemKeywords(item: CollectionItem) {
  return [...new Set([
    itemGroup(item), item.rarity, item.series ?? "", ...(item.tags ?? []), ...item.access,
    ...(item.sources ?? []).flatMap(s => [s.map, s.boss, s.difficulty, s.historical ? "历史" : ""]),
  ].filter(Boolean))];
}

function normalize(text: string) {
  return text.normalize("NFKC").toLowerCase();
}

export function matchingSources(sources: DropSource[], filters: CatalogFilters, words: string[] = []) {
  const { map, boss, difficulty, entrance } = filters;
  return sources.filter(s => (!map || s.map === map) && (!boss || s.boss === boss)
    && (!difficulty || s.difficulty === difficulty)
    && (!entrance || (s.historical ? "历史入口" : "常规入口") === entrance)
    && words.every(word => normalize([s.map, s.boss, s.difficulty, s.historical ? "历史" : ""].join(" ")).includes(word)));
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
    if (group && itemGroup(item) !== group) return [];
    if (series && item.series !== series) return [];
    if (tags.size && !item.tags?.some(tag => tags.has(tag))) return [];
    if (categories.size && !categories.has(item.category ?? "")) return [];
    if (access && !item.access.includes(access)) return [];
    // 掉落地点、难度、首领必须在同一行命中，获取文案不能代替来源证据。
    const text = normalize([item.name, itemGroup(item), item.rarity, item.series, ...(item.tags ?? []),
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
