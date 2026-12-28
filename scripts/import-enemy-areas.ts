/** Supplement the published monster records without turning a level prop into an NPC. */
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import bossIds from "../data/enemies/lc/boss/health-sources.json";
import { getAllBosses } from "../lib/bosses";
import { getBossHealth } from "../lib/boss-health";
import { UNCONFIRMED_AREA, type AreaSupplement, type AreaValue, type PlanHealth } from "../lib/enemy-area-health";
import type { BossDifficulty } from "../types";
import { ABILITY_OBJECTS, BOSS_VARIANTS, LEVELS, PROFILE_OBJECTS } from "./enemy-area-sources";
import { collect, explicitHealth, questArea } from "./import-hunter-monsters";
import { verifyBlueprints, verifyInstalledLevels } from "./verify-enemy-scenes";

type Sources = ReturnType<typeof collect>["sources"];
type Scope = Sources["scopes"][number];
type Task = Scope["tasks"][number];

export function areaPlan({ plans, unique, base, attrs }: Sources, scope: Scope, task: Task, id: number): PlanHealth | undefined {
  const matches = plans.filter(p => p.MonsterPlanID === task.MonsterPlanID && p.UniqueMonsterID === id);
  if (!matches.length) return undefined;
  const multipliers = attrs.filter(a => a.AttributeType === scope.entrance.attribute_type
    && a.MonsterLevel === scope.entrance.dungeon_monster_level && a.MonsterType === unique[id]?.MonsterType);
  if (multipliers.length !== 1 || base[id]?.Health == null) throw new Error(`Unresolved factors: ${scope.map}/${task.MonsterPlanID}/${id}`);
  const max_health = multipliers[0].MaxHealth;
  const health = explicitHealth(base[id].Health, matches, max_health)!;
  return { health, plan_id: task.MonsterPlanID, plan_health: matches[0].Health, max_health };
}

export function bossValue(expected: number, plan: PlanHealth | undefined, historical: boolean, key: string): AreaValue {
  if (!Number.isFinite(expected) || expected <= 0) throw new Error(`Missing boss phase: ${key}`);
  if (plan?.health === expected) return plan;
  // Old phases are indivisible observations. Never retrofit a new set of factors onto an old HP.
  if (historical) return { health: expected, archived: true };
  throw new Error(`Boss phase drift: ${key} MDX=${expected}, plan=${plan?.health ?? "missing"}`);
}

export async function collectAreas() {
  verifyBlueprints();
  const { entries, sources } = collect();
  const { base, scopes, unique, plans } = sources;
  for (const [id] of PROFILE_OBJECTS) {
    if (!entries.some(r => r.data.monster_id === id)) throw new Error(`Missing prop profile: ${id}`);
  }
  const result = new Map<string, AreaSupplement>();
  function row(input: Omit<AreaSupplement, "values" | "base">): AreaSupplement {
    const key = JSON.stringify([input.map, input.area, input.origin, input.id, input.title, input.phase]);
    let record = result.get(key);
    if (!record) {
      record = { ...input, base: base[input.id]?.Health, values: {} };
      result.set(key, record);
    }
    return record;
  }
  function add(record: AreaSupplement, difficulty: BossDifficulty, value: AreaValue) {
    if (record.values[difficulty]) throw new Error(`Duplicate HP: ${record.title}/${record.area}/${difficulty}`);
    record.values[difficulty] = value;
  }
  const bosses = await getAllBosses();
  for (const boss of bosses) {
    const ids = bossIds[boss.slug as keyof typeof bossIds].stages;
    for (const map of [boss.map].flat()) {
      for (const scope of scopes.filter(s => s.map === map)) {
        const health = getBossHealth(boss, scope.difficulty);
        if (health === "unsupported") continue;
        if (health?.length !== ids.length) throw new Error(`Phase count changed: ${boss.slug}/${scope.difficulty}`);
        for (const [index, id] of ids.entries()) {
          const key = `${map}/${scope.difficulty}/${boss.slug}/${index + 1}`;
          const tasks = scope.tasks.filter(t => plans.some(p => p.MonsterPlanID === t.MonsterPlanID && p.UniqueMonsterID === id));
          if (tasks.length > 1) throw new Error(`Ambiguous area: ${key}`);
          const task = tasks[0];
          const area = task ? questArea(task) : UNCONFIRMED_AREA;
          const plan = task && areaPlan(sources, scope, task, id);
          const value = bossValue(health[index], plan, scope.historical, key);
          const pair = BOSS_VARIANTS.find(p => p.primary === id);
          const common = { map, area, origin: "boss" as const, title: boss.title, slug: boss.slug, phase: index + 1 };
          add(row({ ...common, id, variant: pair?.labels[0] }), scope.difficulty, value);
          if (pair) {
            const other = task && areaPlan(sources, scope, task, pair.other);
            if (!other || unique[pair.other]?.Name !== unique[id]?.Name) throw new Error(`Unresolved boss variant: ${key}`);
            add(row({ ...common, id: pair.other, variant: pair.labels[1] }), scope.difficulty, other);
          }
        }
      }
    }
  }

  // A level can contain several copies or meshes for the same object. Store its single-unit HP once.
  for (const { map, area, objects } of LEVELS) {
    const targets = scopes.filter(s => s.map === map && s.tasks.some(t => questArea(t) === area));
    if (!targets.length) throw new Error(`Unmatched level: ${map}/${area}`);
    for (const object of objects) {
      if (object.retired && targets.some(s => !s.historical)) throw new Error(`Recheck retired class: ${object.blueprint}`);
      row({ map, area, id: object.id, title: object.title, origin: "level" });
    }
  }
  for (const { id, owner } of ABILITY_OBJECTS) {
    const owners = [...result.values()].filter(r => r.origin === "boss" && r.id === owner && r.area !== UNCONFIRMED_AREA);
    if (!owners.length || !unique[id]?.Name || !base[id]?.Health) throw new Error(`Unresolved device owner: ${owner}/${id}`);
    for (const { map, area } of owners) row({ map, area, id, title: unique[id].Name, origin: "ability" });
  }
  // These IDs have their own localized identity and dedicated plans. The plan alone
  // cannot establish a spawn trigger, or the exact placement of a beacon.
  for (const scope of scopes) {
    for (const task of scope.tasks) {
      const map = scope.map;
      const area = questArea(task);
      for (const id of [16000001, 18000030]) {
        if (!plans.some(p => p.MonsterPlanID === task.MonsterPlanID && p.UniqueMonsterID === id)) continue;
        if ([...result.values()].some(r => r.map === map && r.area === area && r.id === id)) continue;
        if (unique[id]?.Name !== (id === 16000001 ? "骇影" : "康普尼信标")) throw new Error(`Identity changed: ${id}`);
        row({ map, area, id, title: unique[id].Name, origin: id === 16000001 ? "special" : "plan" });
      }
    }
  }
  for (const record of result.values()) {
    if (record.origin === "boss") continue;
    for (const scope of scopes.filter(s => s.map === record.map)) {
      for (const task of scope.tasks.filter(t => questArea(t) === record.area)) {
        const value = areaPlan(sources, scope, task, record.id);
        if (value) add(record, scope.difficulty, value);
      }
    }
  }
  return [...result.values()];
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args.find(arg => arg !== "--verify-levels") ?? "--dry-run";
  if (!["--dry-run", "--check", "--write"].includes(mode) || args.some(arg => arg !== mode && arg !== "--verify-levels")) {
    throw new Error("Use --dry-run, --check or --write with optional --verify-levels");
  }
  if (args.includes("--verify-levels")) verifyInstalledLevels();
  const rows = await collectAreas();
  const file = "data/enemies/lc/area-health.json";
  const output = "[\n" + rows.map(row => "  " + JSON.stringify(row)).join(",\n") + "\n]\n";
  for (const origin of new Set(rows.map(r => r.origin))) {
    const group = rows.filter(r => r.origin === origin);
    const values = group.flatMap(r => Object.values(r.values));
    console.log(`${origin}: ${group.length} rows, ${values.length} HP, ${values.filter(v => "archived" in v).length} archived without matching factors`);
  }
  const changed = !fs.existsSync(file) || fs.readFileSync(file, "utf8") !== output;
  if (mode === "--write" && changed) fs.writeFileSync(file, output);
  if (mode === "--check" && changed) throw new Error("Hunter area records differ from reviewed sources");
  console.log(`${mode}: ${rows.length} area rows · ${changed ? "changed" : "in sync"}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
