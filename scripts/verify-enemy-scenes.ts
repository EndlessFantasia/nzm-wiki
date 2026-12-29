import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CATALOG_PROPS, JESS_HEALTH_RATIO, JESS_STATUE_ID } from "../lib/enemy-area-health";
import { ABILITY_OBJECTS, BOSS_VARIANTS, LEVELS, PROFILE_OBJECTS, type SceneLevel } from "./enemy-area-sources";
import { DIFFICULTY_WAVES, mountedPresets, presetPrefix, QUEST_PRESETS, verifyQuestPresets } from "./enemy-quest-presets";

type AssetObject = {
  Type: string;
  Name: string;
  Template?: { ObjectPath?: string };
  Properties?: Record<string, unknown>;
};

const units = "Blueprints/GPE/Units/";
function asset(name: string): AssetObject[] {
  return JSON.parse(fs.readFileSync(path.join("refs/Exports/NZM/Content", name + ".json"), "utf8"));
}

function defaults(name: string) {
  const row = asset(name).find(o => o.Name?.startsWith("Default__"));
  if (!row) throw new Error(`Missing class default: ${name}`);
  return row.Properties ?? {};
}

function checkReference(owner: string, target: string) {
  if (!JSON.stringify(asset(owner)).includes(`NZM/Content/${target}.`)) {
    throw new Error(`Missing reference: ${owner} -> ${target}`);
  }
}

export function verifyBlueprints() {
  for (const [id, blueprint, field] of PROFILE_OBJECTS) {
    const props = defaults("AIBehavior/" + blueprint);
    if (!CATALOG_PROPS[id] || props[field] !== id) throw new Error(`Profile object mismatch: ${blueprint}.${field}`);
    if (id === JESS_STATUE_ID && props.HealthRatio !== JESS_HEALTH_RATIO) throw new Error("Jess sculpture ratio changed");
  }
  for (const { id, blueprint, field, ability } of ABILITY_OBJECTS) {
    if (defaults("AIBehavior/" + blueprint)[field] !== id) throw new Error(`Projectile/device mismatch: ${id}`);
    checkReference("AIBehavior/" + ability, "AIBehavior/" + blueprint);
  }
  for (const pair of BOSS_VARIANTS) {
    for (const [i, id] of [pair.primary, pair.other].entries()) {
      const actor = `${id}_${pair.classes[i]}`;
      if (defaults(`AIBehavior/Remake/${actor}/BP_AIChar_${actor}`).NPCAttributeID !== id) throw new Error(`Boss variant mismatch: ${actor}`);
    }
  }
  for (const { objects } of LEVELS) {
    for (const { blueprint, id, override, spawner, retired } of objects) {
      if (retired && override) continue;
      const props = defaults(units + blueprint);
      if (!override && props.GPEUniqueID !== id) throw new Error(`GPE default mismatch: ${blueprint}`);
      if (spawner) checkReference(units + spawner, units + blueprint);
    }
  }
}

/** Inspect the placed actors, not every occurrence of an ID (e.g. task InsideID). */
export function verifyLevel({ level, objects }: SceneLevel, exports: AssetObject[]) {
  for (const object of objects) {
    const name = object.spawner ?? object.blueprint;
    const type = path.posix.basename(name) + "_C";
    const matches = exports.filter(row => row.Type === type);
    if (!matches.length) throw new Error(`${level}: no ${type}`);
    for (const row of matches) {
      if (!object.retired && !row.Template?.ObjectPath?.startsWith(`NZM/Content/${units}${name}.`)) {
        throw new Error(`${level}: unexpected class ${row.Name}`);
      }
      if (object.spawner) continue;
      const override = row.Properties?.GPEUniqueID;
      if (!row.Properties?.NZHealthData || override !== (object.override ? object.id : undefined)) {
        throw new Error(`${level}: missing health or unreviewed GPEUniqueID for ${row.Name}`);
      }
    }
  }
}

// Explicit opt-in only. The pinned toolkit inspects the listed sublevels in place.
// Its temporary JSON stays in its own ignored output directory, outside site data.
export function verifyInstalledLevels() {
  const cache = new Map<string, AssetObject[]>();
  function inspect(asset: string): AssetObject[] {
    const existing = cache.get(asset);
    if (existing) return existing;
    const output = execFileSync("pwsh", ["-NoProfile", "-File", ".agents/skills/nzm-assets/scripts/Invoke-Nzm.ps1",
      "-Command", "inspect", "-Asset", asset], { encoding: "utf8", windowsHide: true });
    const { ok, mountComplete, result } = JSON.parse(output);
    if (!ok || !mountComplete || result.asset !== asset) throw new Error(`Incomplete inspection: ${asset}`);
    const rows = JSON.parse(fs.readFileSync(result.output, "utf8").replace(/^\uFEFF/, ""));
    cache.set(asset, rows);
    return rows;
  }
  const level = (name: string) => inspect(`NZM/Content/Maps/${name}.umap`);
  for (const scene of LEVELS) verifyLevel(scene, level(scene.level));
  for (const quest of [...QUEST_PRESETS, ...DIFFICULTY_WAVES]) verifyQuestPresets(quest, level(quest.level));
  for (const [preset, expected] of Object.entries(mountedPresets)) {
    const data = inspect(presetPrefix + preset + ".uasset").find(row => row.Type === "NZAISpawnPresetData");
    const spawn = data?.Properties?.AISpawnProperty as { AICharacterClass?: { ObjectPath?: string } } | undefined;
    if (spawn?.AICharacterClass?.ObjectPath?.split(".")[0] !== "NZM/Content/AIBehavior/" + expected) {
      throw new Error(`Spawn class changed: ${preset}`);
    }
  }
}
