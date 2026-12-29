/** Import hunter maps by identity. Only reviewed difficulty-specific waves can supply a missing plan. */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import matter from "gray-matter";
import sharp from "sharp";
import manifest from "../data/enemies/lc/monsters/import-sources.json";
import history from "../data/enemies/lc/monsters/historical-health.json";
import bossSources from "../data/enemies/lc/boss/health-sources.json";
import { BOSS_DIFFICULTIES } from "../lib/boss-health";
import { LC_MAPS } from "../lib/lc-maps";
import { MONSTER_KINDS, type HunterMonster, type MonsterAppearance } from "../lib/hunter-monster-health";
import { checkPresetIds, DIFFICULTY_WAVES, presetEvidence, QUEST_PRESETS, spawnEvidence, WAVE_DIFFICULTIES } from "./enemy-quest-presets";
import type { BossDifficulty } from "../types";

type Text = { LocalizedString?: string; SourceString?: string };
type Mode = { map_name: Text; dungeonid_list: string };
type Entrance = { map_name: Text; quest_id: number; attribute_type: number; dungeon_monster_level: number; dungeon_difficulty_des: Text; sub_mode_type: Text; monster_tips_id: string };
type Quest = { DungeonID: number; MonsterPlanID: number; OrderID: number; AreaDisplayName: Text };
type Plan = { MonsterPlanID: number; UniqueMonsterID: number; Health: number };
type Identity = { Name: string; MonsterType: number; NarrativeContent: string; bShouldCook: boolean; MonsterIcon?: { AssetPathName: string } };
type Attribute = { AttributeType: number; MonsterType: number; MonsterLevel: number; MaxHealth: number };
type RecordEvidence = { map: string; difficulty: BossDifficulty; area: string; plan_id: number; plan_health: number; max_health: number; health: number; base_health?: number; source?: string; estimated?: true; spawn_source?: string };
type Scope = { map: string; difficulty: BossDifficulty; entranceId: number; entrance: Entrance; historical: boolean; tasks: Quest[]; tipIds: number[] };
type Gap = { map: string; difficulty?: BossDifficulty; monster_id?: number; reason: string; kind?: "missing-health"; area?: string; quest_id?: number; plan_ids?: number[] };
const root = process.cwd();
const output = path.join(root, "data/enemies/lc/monsters");
const contentDir = path.join(root, "refs/Exports/NZM/Content");
const kinds = { 3: "normal", 4: "captain", 5: "elite" } as const;
const bossIds = new Set(Object.values(bossSources).flatMap(row => row.stages));
function readRows<T>(file: string): Record<string, T> {
  const value = JSON.parse(fs.readFileSync(path.join(contentDir, "DataTables", `${file}.json`), "utf8"));
  const rows = (Array.isArray(value) ? value[0] : value).Rows;
  if (!rows) throw new Error(`Missing table rows: ${file}`);
  return rows;
}
const localized = (text?: Text) => text?.LocalizedString ?? text?.SourceString ?? "";
export const questArea = (quest: Quest) => localized(quest.AreaDisplayName).trim() || `未命名区域（${quest.OrderID}）`;

export function monsterHealth(base: number, matches: Plan[], maxHealth: number, spawnSource?: string) {
  if (!matches.length && !spawnSource) return undefined;
  if (matches.length > 1) throw new Error("Ambiguous monster plan rows");
  const plan = matches.length ? matches[0].Health : 1;
  if (![base, plan, maxHealth].every(value => Number.isFinite(value) && value > 0)) throw new Error("Invalid monster health factor");
  return {
    plan_health: plan, max_health: maxHealth, health: Math.round(base * plan * maxHealth),
    ...(!matches.length && { estimated: true as const, spawn_source: spawnSource }),
  };
}

// Boss phases and scenery never use a monster spawn as a substitute for an explicit plan.
export function explicitHealth(base: number, matches: Plan[], maxHealth: number): number | undefined {
  return monsterHealth(base, matches, maxHealth)?.health;
}

/** Region names may repeat across maps. Never merge them without the map identity. */
export function appearanceKey(map: string, area: string) { return JSON.stringify([map, area]); }

// Different difficulties can share the same plan. Bind every reviewed wave to its entrance, too.
function reviewedSpawns(scopes: Scope[]) {
  const subModes = readRows<{ sub_mode_type: number }>("System/Dungeon/DungeonSubModeTypeDefineTable");
  const spawns = new Map<string, string>();
  for (const wave of DIFFICULTY_WAVES) {
    for (const difficulty of wave.difficulties) {
      const scope = scopes.find(s => !s.historical && s.map === wave.map && s.difficulty === difficulty);
      const tasks = scope?.tasks.filter(q => questArea(q) === wave.area);
      if (!scope || tasks?.length !== 1 ||
        subModes[localized(scope.entrance.sub_mode_type)]?.sub_mode_type !== WAVE_DIFFICULTIES[difficulty].id) {
        throw new Error(`Unmatched spawn branch: ${wave.map}/${wave.area}/${difficulty}`);
      }
      for (const id of wave.ids) {
        const key = `${scope.entranceId}/${tasks[0].MonsterPlanID}/${id}`;
        if (spawns.has(key)) throw new Error(`Duplicate spawn evidence: ${key}`);
        spawns.set(key, spawnEvidence(wave, difficulty, id));
      }
    }
  }
  return spawns;
}

export function collect() {
  checkPresetIds();
  const modes = Object.values(readRows<Mode>("LuaDataTable/HunterModeinfoTable"));
  const entrances = readRows<Entrance>("System/Dungeon/NewEntranceInfoTable");
  const tips = readRows<{ monster_ids: string; elite_ids: string; boss_ids: string }>("System/Dungeon/DungeonMonsterTipsTable");
  const quests = Object.values(readRows<Quest>("HunterIntraquestTable"));
  const plans = Object.values(readRows<Plan>("HunterIntraMonsterTable"));
  const unique = readRows<Identity>("MonsterUniqueIDTable");
  const base = readRows<{ Health: number }>("HunterBaseMonsterTable");
  const attrs = Object.values(readRows<Attribute>("MonsterAttrTypeConfig"));
  const scopes: Scope[] = [];
  const eliteTips = new Set<number>();
  const bossTips = new Set<number>();
  const gaps: Gap[] = [];
  const knownMaps = new Set(LC_MAPS.map(m => m.name));
  for (const mode of modes) if (!knownMaps.has(localized(mode.map_name))) throw new Error(`Unreviewed hunter map: ${localized(mode.map_name)}`);
  for (const { name: map } of LC_MAPS) {
    const ids = [...new Set(modes.filter(m => localized(m.map_name) === map).flatMap(m => m.dungeonid_list.split(";").filter(Boolean)))];
    const archived = manifest.historicalEntrances.find(row => row.map === map);
    for (const id of ids) if (!entrances[id]) throw new Error(`Missing entrance ${id}`);
    for (const { value: difficulty, label } of BOSS_DIFFICULTIES) {
      const matches = ids.filter(id => localized(entrances[id].dungeon_difficulty_des) === label);
      // 仅回查上一版图鉴已核实的入口。历史同名地图还有竞速等其他任务，不能按名称兜底。
      const previousId = archived?.[difficulty];
      const historical = !matches.length && previousId !== undefined;
      if (historical) matches.push(String(previousId));
      if (!matches.length && difficulty === "overlimit") {
        gaps.push({ map, difficulty, reason: "地图没有该难度入口，未生成血量" });
        continue;
      }
      if (matches.length !== 1) throw new Error(`${map}/${label}: ${matches.length} entrances`);
      const entrance = entrances[matches[0]];
      if (localized(entrance?.map_name) !== map || localized(entrance?.dungeon_difficulty_des) !== label) {
        throw new Error(`${map}/${label}: mismatched entrance ${matches[0]}`);
      }
      const tasks = quests.filter(q => q.DungeonID === entrance.quest_id).sort((a, b) => a.OrderID - b.OrderID);
      if (!tasks.length) throw new Error(`${map}/${label}: no quest plans`);
      const tip = tips[entrance.monster_tips_id];
      if (!tip) gaps.push({ map, difficulty, reason: `缺少入口提示表 ${entrance.monster_tips_id}` });
      if (tip) {
        for (const id of tip.elite_ids.split("|").filter(Boolean)) eliteTips.add(Number(id));
        for (const id of tip.boss_ids.split("|").filter(Boolean)) bossTips.add(Number(id));
      }
      const tipIds = tip ? [...new Set(`${tip.monster_ids}|${tip.elite_ids}`.split("|").filter(Boolean).map(Number))] : [];
      scopes.push({ map, difficulty, entranceId: Number(matches[0]), entrance, historical, tasks, tipIds });
    }
  }
  const planIds = new Set(scopes.flatMap(s => s.tasks.map(q => q.MonsterPlanID)));
  const saved = history.records.filter(row => scopes.some(s => s.historical && s.entranceId === row.entrance_id));
  const spawns = reviewedSpawns(scopes);
  const waveIds = new Set(DIFFICULTY_WAVES.flatMap(wave => wave.ids));
  const candidateIds = [...new Set([...plans.filter(p => planIds.has(p.MonsterPlanID)).map(p => p.UniqueMonsterID), ...scopes.flatMap(s => s.tipIds), ...manifest.monsters.map(m => m.id), ...saved.map(row => row.monster_id), ...waveIds])].sort((a, b) => a - b);
  const exclusions: { monster_id: number; name: string; reason: string }[] = [];
  // 类型 6 同时用于首领和少数精英。只调整图鉴分类，倍率查询继续使用真实 MonsterType。
  const kindFor = (id: number) => {
    const type = unique[id].MonsterType;
    if (bossIds.has(id) || bossTips.has(id)) return undefined;
    if (type === 6 && eliteTips.has(id)) return "elite";
    return kinds[type as keyof typeof kinds];
  };
  const published = candidateIds.filter(id => {
    const identity = unique[id];
    const manual = manifest.exclusions.find(m => m.id === id);
    const reason = manual?.reason ?? (!identity ? "身份表缺行，不能推断名称与类型" : !identity.bShouldCook ? "身份未启用烹饪，暂不发布" : !identity.Name || identity.Name === "None" ? "身份名称为空，暂不发布" : !kindFor(id) ? `MonsterType=${identity.MonsterType}，不属于普通/队长/精英图鉴` : undefined);
    if (reason) { exclusions.push({ monster_id: id, name: identity?.Name ?? "", reason }); return false; }
    return true;
  });
  for (const id of waveIds) if (!published.includes(id)) throw new Error(`Unresolved spawn identity: ${id}`);
  for (const quest of QUEST_PRESETS) {
    const scopesForArea = scopes.filter(s => s.map === quest.map && s.tasks.some(q => questArea(q) === quest.area));
    for (const id of quest.ids) {
      if (!published.includes(id) || !scopesForArea.some(s => s.tipIds.includes(id))) {
        throw new Error(`Unmatched quest preset: ${quest.map}/${quest.area}/${id}`);
      }
    }
  }
  const entries: { file: string; data: HunterMonster; body: string }[] = [];
  const images: { source: string; target: string }[] = [];
  const evidence = {
    schema_version: 3,
    scope: "按入口、区域和怪物 ID 核对专属计划或难度刷怪配置。仅有地图提示或未区分难度的预设不计入出场。未记录不代表不会出现。",
    formula: "Math.round(base_health * plan_health * max_health)",
    estimate: "estimated=true 时仅以已核实的难度刷怪配置补充出场，专属计划缺行按 plan_health=1 推算。plan_id 为该关所查计划，不代表存在专属行。",
    sources: { identity: "MonsterUniqueIDTable", base_health: "HunterBaseMonsterTable", plan_health: "HunterIntraMonsterTable", max_health: "MonsterAttrTypeConfig", entrance: "NewEntranceInfoTable", area: "HunterIntraquestTable", map_roster: "DungeonMonsterTipsTable" },
    entrances: scopes.map(s => ({ map: s.map, difficulty: s.difficulty, ...(s.historical ? { historical: true } : {}), id: s.entranceId, quest_id: s.entrance.quest_id, attribute_type: s.entrance.attribute_type, monster_level: s.entrance.dungeon_monster_level, tips_id: s.entrance.monster_tips_id })),
    exclusions, gaps,
    monsters: [] as { monster_id: number; title: string; monster_type: number; base_health: number | null; appearances: { map: string; area: string; source: string }[]; records: RecordEvidence[] }[],
  };
  const usedSlugs = new Set<string>();
  for (const id of published) {
    const identity = unique[id];
    const item = manifest.monsters.find(m => m.id === id);
    const kind = kindFor(id)!;
    const slug = item?.slug ?? `${identity.Name}-${id}`;
    if (usedSlugs.has(slug) || /[/\\]/.test(slug)) throw new Error(`Unsafe or duplicate slug: ${slug}`);
    usedSlugs.add(slug);
    const title = item?.title ?? identity.Name;
    const baseHealth = base[id]?.Health;
    const records: RecordEvidence[] = [];
    const byArea = new Map<string, MonsterAppearance>();
    const appearanceSources = new Map<string, string>();
    const addArea = (map: string, area: string, source: string) => {
      const key = appearanceKey(map, area);
      if (!byArea.has(key)) byArea.set(key, { map, area, health: {}, source_plans: {} });
      appearanceSources.set(key, source);
      return byArea.get(key)!;
    };
    for (const scope of scopes) {
      for (const q of scope.tasks) {
        const matches = plans.filter(p => p.MonsterPlanID === q.MonsterPlanID && p.UniqueMonsterID === id);
        const area = questArea(q);
        // 退场入口缺失整行时仅复用同一历史记录，不能拼接不同版本的基础值和倍率。
        if (scope.historical && (!matches.length || baseHealth === undefined)) {
          const previous = saved.find(r => r.entrance_id === scope.entranceId && r.monster_id === id
            && r.map === scope.map && r.difficulty === scope.difficulty && r.area === area && r.plan_id === q.MonsterPlanID);
          if (previous) {
            const { plan_id, base_health, plan_health, max_health, health } = previous;
            if (Math.round(base_health * plan_health * max_health) !== health) throw new Error(`Invalid historical health: ${id}/${plan_id}`);
            const row = addArea(scope.map, area, history.source);
            row.health[scope.difficulty] = health;
            row.source_plans[scope.difficulty] = plan_id;
            records.push({ map: scope.map, difficulty: scope.difficulty, area, plan_id, base_health, plan_health, max_health, health, source: history.source });
            continue;
          }
        }
        const spawn = spawns.get(`${scope.entranceId}/${q.MonsterPlanID}/${id}`);
        if (!matches.length && !spawn) continue;
        const row = addArea(scope.map, area, matches.length
          ? "HunterIntraquestTable + HunterIntraMonsterTable 专属计划行"
          : "按难度核实的关卡刷怪预设，见各记录 spawn_source");
        if (row.source_plans[scope.difficulty] !== undefined) throw new Error(`Duplicate area ${id}/${scope.map}/${scope.difficulty}/${area}`);
        row.source_plans[scope.difficulty] = q.MonsterPlanID;
        const multipliers = attrs.filter(a => a.AttributeType === scope.entrance.attribute_type && a.MonsterLevel === scope.entrance.dungeon_monster_level && a.MonsterType === identity.MonsterType);
        if (!Number.isFinite(baseHealth) || baseHealth <= 0 || multipliers.length !== 1) {
          gaps.push({ kind: "missing-health", map: scope.map, area, difficulty: scope.difficulty,
            monster_id: id, quest_id: scope.entrance.quest_id, plan_ids: [q.MonsterPlanID],
            reason: "基础血量缺失或属性倍率不唯一，保留出场记录但不计算血量" });
          continue;
        }
        const value = monsterHealth(baseHealth, matches, multipliers[0].MaxHealth, spawn)!;
        row.health[scope.difficulty] = value.health;
        if (value.estimated) (row.estimated ??= []).push(scope.difficulty);
        records.push({ map: scope.map, difficulty: scope.difficulty, area, plan_id: q.MonsterPlanID, ...value });
      }
    }
    for (const quest of QUEST_PRESETS) {
      if (quest.ids.includes(id) && !byArea.has(appearanceKey(quest.map, quest.area))) {
        addArea(quest.map, quest.area, presetEvidence(quest, id));
      }
    }
    for (const scope of scopes) {
      if (scope.tipIds.includes(id) && ![...byArea.values()].some(r => r.map === scope.map)) addArea(scope.map, "区域待核实", "DungeonMonsterTipsTable 入口提示，仅证明地图归属");
    }
    if (item && "unknown_area" in item && item.unknown_area && ![...byArea.values()].some(r => r.map === manifest.map)) addArea(manifest.map, item.unknown_area, item.appearance_source!);
    const appearances = [...byArea.values()].sort((a, b) => LC_MAPS.findIndex(m => m.name === a.map) - LC_MAPS.findIndex(m => m.name === b.map));
    if (!appearances.length) throw new Error(`No evidenced appearances ${id}`);
    let image: string | undefined = `/webp/icons/enemies/npc-${id}.webp`;
    if (!fs.existsSync(path.join(root, "public", image))) {
      const assetPath = identity.MonsterIcon?.AssetPathName?.split(".")[0];
      const source = assetPath?.startsWith("/Game/") ? path.join(contentDir, `${assetPath.slice(6)}.png`) : "";
      if (source && fs.existsSync(source)) images.push({ source, target: path.join(root, "public", image) });
      else {
        gaps.push({ map: [...new Set(appearances.map(r => r.map))].join("、"), monster_id: id, reason: "缺少已导出头像，使用占位图" });
        image = undefined;
      }
    }
    const file = path.join(output, `${slug}.mdx`);
    const existing = fs.existsSync(file) ? matter(fs.readFileSync(file, "utf8")) : null;
    const narrative = identity.NarrativeContent;
    const data: HunterMonster = { ...existing?.data, slug, title, monster_id: id, kind, description: narrative && narrative !== "None" ? narrative : `猎场${MONSTER_KINDS[kind]}怪物`, appearances };
    if (image) data.image = image; else delete data.image;
    const body = existing?.content ?? "\n血量按地图、难度与区域分别列出。\n";
    entries.push({ file, data, body });
    evidence.monsters.push({ monster_id: id, title, monster_type: identity.MonsterType, base_health: baseHealth ?? null, appearances: appearances.map(r => ({ map: r.map, area: r.area, source: appearanceSources.get(appearanceKey(r.map, r.area))! })), records });
  }
  const layout = scopes.map(s => ({ map: s.map, difficulty: s.difficulty, ...(s.historical ? { historical: true } : {}), areas: s.tasks.map(questArea), orders: s.tasks.map(q => q.OrderID) }));
  return { entries, evidence, images, layout, sources: { scopes, plans, unique, base, attrs } };
}

async function main() {
  const mode = process.argv[2] ?? "--dry-run";
  if (!["--dry-run", "--check", "--audit", "--write"].includes(mode)) throw new Error("Use --dry-run, --check, --audit or --write");
  const { entries, evidence, images, layout } = collect();
  // Serialize everything before writing, so validation/serialization errors cannot leave partial MDX.
  const writes: { file: string; content: string }[] = [];
  const layoutFile = path.join(output, "map-layout.json");
  const layoutContent = `${JSON.stringify(layout, null, 2)}\n`;
  if (!fs.existsSync(layoutFile) || fs.readFileSync(layoutFile, "utf8") !== layoutContent) writes.push({ file: layoutFile, content: layoutContent });
  for (const entry of entries) {
    const previous = fs.existsSync(entry.file) ? matter(fs.readFileSync(entry.file, "utf8")).data : null;
    const data: Partial<HunterMonster> = { ...entry.data };
    delete data.slug;
    if (JSON.stringify(previous) !== JSON.stringify(data)) writes.push({ file: entry.file, content: matter.stringify(entry.body, data) });
  }
  const evidenceFile = path.join(output, "evidence.json");
  const previous = fs.existsSync(evidenceFile) ? JSON.parse(fs.readFileSync(evidenceFile, "utf8")) : null;
  if (JSON.stringify(previous) !== JSON.stringify(evidence)) writes.push({ file: evidenceFile, content: `${JSON.stringify(evidence, null, 2)}\n` });
  for (const map of LC_MAPS) console.log(`${map.name}: ${entries.filter(e => e.data.appearances.some(a => a.map === map.name)).length} monsters; ${evidence.monsters.reduce((n, m) => n + m.records.filter(r => r.map === map.name).length, 0)} health values`);
  console.log(`Exclusions: ${JSON.stringify(evidence.exclusions)}`);
  console.log(`Gaps: ${JSON.stringify(evidence.gaps.filter(gap => gap.kind !== "missing-health"))}`);
  const missingHealth = evidence.gaps.filter(gap => gap.kind === "missing-health");
  console.log(`Estimated with verified spawns: ${evidence.monsters.flatMap(m => m.records).filter(r => r.estimated).length}`);
  console.log(`Missing health: ${missingHealth.length}; ${entries.filter(entry => !entry.data.appearances.some(row => Object.keys(row.health).length)).length} monsters have no health values. Details: data/enemies/lc/monsters/evidence.json (after --write).`);
  console.log(`${mode}: ${entries.length} unique monsters; ${writes.length} changed files; ${images.length} new portraits; ${evidence.monsters.reduce((n, m) => n + m.records.length, 0)} health values.`);
  if (mode === "--write") {
    const converted = await Promise.all(images.map(async img => ({ file: img.target, content: await sharp(img.source).webp({ quality: 85 }).toBuffer() })));
    for (const item of [...converted, ...writes]) fs.writeFileSync(item.file, item.content);
  }
  if (mode === "--check" && (writes.length || images.length)) process.exitCode = 1;
  if (mode === "--audit" && (missingHealth.length || writes.length || images.length)) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main().catch(error => { console.error(error); process.exitCode = 1; });
