import type { Boss, BossDifficulty, Enemy } from "@/types";
import { DEFAULT_BOSS_DIFFICULTY, formatBossHealthSummary, getBossPhaseCount } from "./boss-health";
import { UNCONFIRMED_AREA, type AreaSupplement } from "./enemy-area-health";
import { LC_MAPS } from "./lc-maps";
import { hasMonsterAppearance, MONSTER_KINDS, summarizeMonsterHealth, type HunterMonster } from "./hunter-monster-health";
import { groupMonstersByStage } from "./hunter-monster-stages";
import layout from "@/data/enemies/lc/monsters/map-layout.json";
import bossSources from "@/data/enemies/lc/boss/health-sources.json";
import areaHealth from "@/data/enemies/lc/area-health.json";

export const ENEMY_KINDS = { boss: "首领", ...MONSTER_KINDS };
export const ENEMY_ORDER = ["boss", "elite", "captain", "normal"] as const;
export type EnemyKind = typeof ENEMY_ORDER[number];
export type EnemyScope = "all" | "monsters" | "td";
export type EnemyFilters = { query: string; map: string; area: string; kind: string };

const bossStages = (areaHealth as AreaSupplement[]).filter(row => row.origin === "boss");

export function bossStageIds(slug: string) {
  return bossSources[slug as keyof typeof bossSources]?.stages ?? [];
}

type Identity =
  | { source: "bosses"; data: Boss; stages: AreaSupplement[] }
  | { source: "monsters"; data: HunterMonster }
  | { source: "td"; data: Enemy };
export type EnemyEntry = Identity & {
  kind: EnemyKind;
  maps: string[];
  href: string;
  image?: string;
  duplicate: boolean;
};

export function enemyLayout(map: string, difficulty: BossDifficulty) {
  return layout.find(row => row.map === map && row.difficulty === difficulty);
}

export function historicalMap(map: string) {
  const entries = layout.filter(row => row.map === map);
  return entries.length > 0 && entries.every(row => row.historical);
}

export function enemyMaps(monsters: HunterMonster[], tower: Enemy[]) {
  const hunter = new Set(monsters.flatMap(monster => monster.appearances.map(row => row.map)));
  return {
    hunter: LC_MAPS.filter(m => hunter.has(m.name)).map(m => m.name)
      .sort((a, b) => Number(historicalMap(a)) - Number(historicalMap(b))),
    tower: [...new Set(tower.flatMap(entry => entry.map ?? []))].sort((a, b) => a.localeCompare(b, "zh-CN", { numeric: true })),
  };
}

// 身份来自独立路由。跨图共用一个档案，同名的不同 ID 保留各自的图标、数值和详情链接。
export function makeEnemyIndex(bosses: Boss[], monsters: HunterMonster[], tower: Enemy[]) {
  const entries: EnemyEntry[] = [];
  for (const data of bosses) {
    entries.push({ source: "bosses", data, stages: bossStages.filter(row => row.slug === data.slug),
      kind: "boss", maps: [data.map].flat(), duplicate: false,
      href: `/bosses/${encodeURIComponent(data.slug)}`, image: `/icons/enemies/lc/boss/${data.slug}.png` });
  }
  for (const data of monsters) {
    entries.push({ source: "monsters", data, kind: data.kind, duplicate: false, image: data.image,
      maps: [...new Set(data.appearances.map(row => row.map))],
      href: `/enemies/lc/monsters/${encodeURIComponent(data.slug)}` });
  }
  for (const data of tower) {
    entries.push({ source: "td", data, kind: data.type, maps: [data.map ?? []].flat(), duplicate: false,
      href: `${data.linkPrefix}/${encodeURIComponent(data.slug)}`, image: `/icons/enemies/${data.iconPrefix}/${data.slug}.png` });
  }
  const catalogMaps = enemyMaps(monsters, tower);
  const order = [...catalogMaps.hunter, ...catalogMaps.tower];
  const titles = new Map<string, number>();
  for (const row of entries) {
    row.maps.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    for (const map of row.maps) {
      const key = `${row.data.title}/${map}`;
      titles.set(key, (titles.get(key) ?? 0) + 1);
    }
  }
  for (const row of entries) {
    row.duplicate = row.maps.some(map => (titles.get(`${row.data.title}/${map}`) ?? 0) > 1);
  }
  // 地图内先列首领，首领之间保留各地图原有的出场顺序。
  entries.sort((a, b) => order.indexOf(a.maps[0]) - order.indexOf(b.maps[0])
    || ENEMY_ORDER.indexOf(a.kind) - ENEMY_ORDER.indexOf(b.kind)
    || (a.kind === "boss" ? 0 : a.data.title.localeCompare(b.data.title, "zh-CN")));
  return { entries, maps: catalogMaps };
}

function normalize(value: string) {
  return value.normalize("NFKC").toLowerCase().replaceAll("×", "x");
}

const mapTerms = new Map(LC_MAPS.map(m => [m.name, [m.name, ...(m.aliases ?? [])].join(" ")]));

export function filterEnemies(
  entries: EnemyEntry[],
  { query, kind, map, area }: EnemyFilters,
  difficulty: BossDifficulty = DEFAULT_BOSS_DIFFICULTY,
) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const matches = entries.flatMap((entry): EnemyEntry[] => {
    if ((kind && kind !== entry.kind) || (map && !entry.maps.includes(map))) return [];
    if (area && entry.source === "td") return [];
    const data = entry.data;
    const subject = normalize([data.title, "nickname" in data && data.nickname, data.slug,
      ENEMY_KINDS[entry.kind], entry.source === "td" ? "塔防" : "猎场",
      ...(entry.source === "bosses" ? ["boss", ...bossStageIds(data.slug), ...(entry.data.phaseNames ?? [])] : []),
      "monster_id" in data ? data.monster_id : "", data.description].filter(Boolean).join(" "));
    const remaining = terms.filter(term => !subject.includes(term));
    const locationMatches = (name: string, region = "") => {
      if ((map && map !== name) || (area && area !== region)) return false;
      const location = normalize(`${mapTerms.get(name) ?? name} ${region}`);
      return remaining.every(term => location.includes(term));
    };
    if (entry.source === "monsters") {
      const appearances = entry.data.appearances.filter(row => hasMonsterAppearance(row, difficulty)
        && locationMatches(row.map, row.area));
      return appearances.length ? [{ ...entry, maps: entry.maps.filter(name => appearances.some(a => a.map === name)),
        data: { ...entry.data, appearances } }] : [];
    }
    if (entry.source === "bosses") {
      const stages = entry.stages.filter(row => row.values[difficulty] && locationMatches(row.map, row.area));
      const maps = entry.maps.filter(name => stages.some(row => row.map === name));
      return maps.length ? [{ ...entry, maps, stages }] : [];
    }
    const maps = entry.maps.filter(name => locationMatches(name));
    return maps.length ? [{ ...entry, maps }] : [];
  });
  return map ? matches.sort((a, b) => ENEMY_ORDER.indexOf(a.kind) - ENEMY_ORDER.indexOf(b.kind)) : matches;
}

export type AreaHp = { area: string; health?: number; phase?: string; estimated?: boolean };

/** A layout shared with another difficulty does not establish an appearance. */
export function enemyAreaHealth(entry: EnemyEntry, map: string, difficulty: BossDifficulty): AreaHp[] {
  const scope = enemyLayout(map, difficulty);
  if (!scope || entry.source === "td") return [];
  const rows: AreaHp[] = [];
  if (entry.source === "monsters") {
    for (const row of entry.data.appearances) {
      if (row.map === map && scope.areas.includes(row.area) && hasMonsterAppearance(row, difficulty)) {
        rows.push({ area: row.area, health: row.health[difficulty],
          ...(row.estimated?.includes(difficulty) && { estimated: true }) });
      }
    }
  } else {
    for (const stage of entry.stages) {
      const value = stage.values[difficulty];
      if (stage.map !== map || !value) continue;
      const phase = stage.variant ?? (stage.phase && getBossPhaseCount(entry.data) > 1
        ? entry.data.phaseNames?.[stage.phase - 1] ?? `第 ${stage.phase} 阶段` : undefined);
      rows.push({ area: stage.area, health: value.health, phase });
    }
  }
  const order = [...scope.areas, UNCONFIRMED_AREA];
  return rows.sort((a, b) => order.indexOf(a.area) - order.indexOf(b.area));
}

export function enemyAreaOptions(entries: EnemyEntry[], map: string, difficulty: BossDifficulty, selected = "") {
  const scope = enemyLayout(map, difficulty);
  if (!scope) return [];
  const seen = new Set(entries.filter(entry => entry.maps.includes(map))
    .flatMap(entry => enemyAreaHealth(entry, map, difficulty).map(row => row.area)));
  const options = [...scope.areas, UNCONFIRMED_AREA].filter(area => seen.has(area));
  // Keep a real selection even when switching to a difficulty with no records there.
  if (selected && !seen.has(selected) && (layout.some(row => row.map === map && row.areas.includes(selected))
    || bossStages.some(row => row.map === map && row.area === selected))) options.push(selected);
  return options;
}

export function enemyStages(results: EnemyEntry[], difficulty: BossDifficulty, map: string, area: string) {
  const monsters = results.filter(entry => entry.source === "monsters");
  const byId = new Map(monsters.map(entry => [entry.data.monster_id, entry]));
  const maps = new Set(monsters.flatMap(entry => entry.maps));
  const visible = new Set<number>();
  const groups = groupMonstersByStage(monsters.map(entry => entry.data), difficulty, { map, area })
    .filter(group => maps.has(group.name))
    .map(group => ({
      ...group,
      sections: group.sections.filter(section => section.entries.length).map(section => ({
        ...section,
        entries: section.entries.map(({ monster, row }) => {
          visible.add(monster.monster_id);
          return { ...byId.get(monster.monster_id)!, maps: [row.map], data: { ...monster, appearances: [row] } };
        }),
      })),
    }))
    .filter(group => group.sections.length || !group.supported)
    .sort((a, b) => Number(historicalMap(a.name)) - Number(historicalMap(b.name)));
  return { groups, count: visible.size };
}

export function enemyHealth(entry: EnemyEntry, difficulty: BossDifficulty) {
  if (entry.source === "td") {
    const { hp, base_hp } = entry.data;
    return { title: hp == null && base_hp != null ? "基础血量" : "血量",
      label: (hp ?? base_hp)?.toLocaleString("zh-CN") ?? "待核实", partial: false };
  }
  if (entry.source === "bosses") {
    return { title: "血量", label: formatBossHealthSummary(entry.data, difficulty), partial: false };
  }
  const rows = entry.data.appearances.filter(row => {
    const scope = enemyLayout(row.map, difficulty);
    return scope?.areas.includes(row.area) && hasMonsterAppearance(row, difficulty);
  });
  return rows.length
    ? { title: "血量", ...summarizeMonsterHealth(rows, difficulty) }
    : { title: "血量", label: "无此难度", partial: false };
}
