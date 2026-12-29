import fs from "node:fs";
import path from "node:path";
import type { BossDifficulty } from "../types";

const PRESETS: Record<number, string> = {
  11103031: "Common-MUT/MUTBurster",
  11203051: "Common-MUT/MUTMadman_Elite",
  14001031: "Common-KL/KLZombieMan",
  14002031: "Common-KL/KLZombieWoman",
  14003031: "Common-KL/KLFatZombie",
  14005031: "Common-KL/KLSpider",
  14007041: "Common-KL/KLBat_Air",
  14008041: "Common-KL/KLPriest",
  14502031: "Common-LC/LCChild",
  14507031: "Common-LC/LCSnakeDog_Balanced",
  14507033: "Common-LC/LCSnakeDog_Attacker_LodSettingChanged",
  18101031: "Common-RM/RMAggressDog",
  18103041: "Common-RM/RMFatBoy",
  18104031: "Common-RM/RMZombie",
  18105031: "Common-RM/RMPoison",
  18106031: "Common-RM/RMBunny",
  18107041: "Common-RM/RMNurse",
  18108041: "Common-RM/RMChaser",
  18109031: "Common-RM/RMSuicideSpiderSpline",
  18110031: "Common-RM/RMMozzieLand",
  18117031: "Common-RM/RMDeathScythe",
  18122031: "Common-RM/RMMiner",
  18123031: "Common-RM/RMPrisoner",
  18124041: "Common-RM/RMBigArm",
  18143031: "Common-RM/RMNepalZombieLab",
  18146041: "Common-RM/RMStickPolice",
  18148041: "Common-RM/RMIceWolf",
  18150011: "Common-RM/VikingZombie_Man",
  18151011: "Common-RM/VikingZombie_Woman",
  18151041: "Common-RM/RMPoisonGas",
  18152031: "Common-MUT/MUT_Spitter_City",
  18153031: "Common-MUT/MUT_Spitter_Lab",
  18154041: "Common-MUT/MUT_FatZombie_Lab",
  18155041: "Common-MUT/MUT_FatZombie_Viking",
  18160041: "Common-CPN/CPN_WeakFrostGiant_Fire_New",
  18161041: "Common-CPN/CPN_WeakFrostGiant_Ice_New",
  18162031: "Common-RM/RMZombie_Female",
  18163031: "Common-RM/RMZombie_Worker",
  18166031: "Common-RM/RMBoomBugJC_Wall",
  18259051: "Common-MUT/MUTShaman",
};

const easter = "L02_DarkEaster/Quest/Level/";
const ice = (zone: string) => `LM01_Iceland/Quest/Area_${zone}/Level/Quest_Iceland_Area_${zone}`;

export interface QuestPresets {
  map: string;
  area: string;
  level: string;
  ids: number[];
}

// Evidence of region only. Names of difficulty-specific sublevels do not select a wiki difficulty.
export const QUEST_PRESETS: QuestPresets[] = [
  { map: "黑暗复活节", area: "巴黎1区", level: easter + "Paris_1/Quest_1_Paris1_DarkEaster_NightmarePlus", ids: [18104031, 18105031, 18103041] },
  { map: "黑暗复活节", area: "巴黎2区", level: easter + "Paris_2/Quest_2_Paris2_DarkEaster_NightmarePlus", ids: [18104031, 18124041, 18163031, 18103041, 18108041] },
  { map: "黑暗复活节", area: "红磨坊", level: easter + "MoulinRouge/Quest_3_MoulinRouge_DarkEaster_NightmarePlus", ids: [18104031, 18106031, 18108041, 18109031] },
  { map: "黑暗复活节", area: "凯旋门", level: easter + "Triumph/Quest_4_Triumph_DarkEaster_NightmarePlus", ids: [18104031, 18110031, 18124041, 18103041, 18108041, 18101031] },
  { map: "黑暗复活节", area: "死亡骑士", level: easter + "DeathKnight/Quest_DeathKnight_DarkEaster_Hard", ids: [18101031, 18117031] },
  { map: "冰点源起", area: "北欧城市", level: ice("A"), ids: [18152031, 18151041, 18146041] },
  { map: "冰点源起", area: "地下实验室A", level: ice("B1"), ids: [18154041, 18153031, 18143031] },
  { map: "冰点源起", area: "地下实验室B", level: ice("B2"), ids: [18143031, 18153031, 18154041, 18146041] },
  { map: "冰点源起", area: "北欧森林", level: ice("C"), ids: [18148041, 18150011, 18152031, 18160041, 18161041] },
  { map: "冰点源起", area: "英灵殿", level: ice("D"), ids: [18150011, 18151011, 18259051] },
  { map: "冰点源起", area: "地下实验室", level: ice("B"), ids: [18154041, 18143031, 18153031, 18151041] },
  { map: "樱之城", area: "洞穴", level: "L03_SakuraCity/Quest/Level/C2/Quest_Cave_SakuraCity_Normal", ids: [18122031] },
  { map: "昆仑神宫", area: "九层妖塔", level: "LM02_KunLun/Quest/ZoneB1_Tower/Level/Quest_ZoneB1_Tower", ids: [18166031] },
];

// The entrance sub-mode selects a wave. MonsterLevel selects a health factor independently.
export const WAVE_DIFFICULTIES = {
  heroic: { id: 4, name: "Hero" },
  inferno: { id: 5, name: "Hell" },
  torment: { id: 6, name: "Torture_I" },
} as const satisfies Partial<Record<BossDifficulty, { id: number; name: string }>>;
type WaveDifficulty = keyof typeof WAVE_DIFFICULTIES;
export type DifficultyWave = QuestPresets & {
  difficulties: WaveDifficulty[];
  mission?: { blueprint: string; actor: string };
  presets?: Record<number, string>;
};
const classic: WaveDifficulty[] = ["heroic", "inferno", "torment"];
const lingc = "LC01_MetroLingc/Quest/ReLevel/";

// Direct DungeonDifficultyLevels are verified inside the same spawn configuration as the
// positive preset. A second source is a specific actor selected by a reviewed BppQuest array.
export const DIFFICULTY_WAVES: DifficultyWave[] = [
  { map: "大都会x灵笼", area: "花萼兽", level: lingc + "D2_LingLong/Quest_LingLong_MetropoLingc",
    difficulties: classic, ids: [14507031, 14507033] },
  { map: "黑暗复活节", area: "红磨坊", level: easter + "MoulinRouge/Quest_3_MoulinRouge_DarkEaster_NightmarePlus",
    difficulties: ["inferno"], ids: [18104031, 18106031] },
  { map: "冰点源起", area: "北欧城市", level: ice("A"), difficulties: classic,
    ids: [18104031, 18151041, 18152031, 18155041, 18162031] },
  { map: "冰点源起", area: "地下实验室A", level: ice("B1"), difficulties: ["inferno"], ids: [18143031] },
  { map: "冰点源起", area: "地下实验室B", level: ice("B2"), difficulties: classic,
    ids: [11103031, 18143031, 18146041, 18153031, 18154041] },
  { map: "冰点源起", area: "北欧森林", level: ice("C"), difficulties: classic, ids: [18150011, 18160041, 18161041] },
  { map: "冰点源起", area: "北欧森林", level: ice("C"), difficulties: ["inferno"], ids: [18104031, 18105031] },
  { map: "冰点源起", area: "地下实验室", level: ice("B"), difficulties: classic, ids: [18143031, 18151041, 18153031, 18154041] },
  { map: "樱之城", area: "洞穴", level: "L03_SakuraCity/Quest/Level/C2/Quest_Cave_SakuraCity_Normal",
    difficulties: classic, ids: [18122031, 18123031] },
  { map: "昆仑神宫", area: "九层妖塔", level: "LM02_KunLun/Quest/ZoneB1_Tower/Level/Quest_ZoneB1_Tower",
    difficulties: classic, ids: [14001031, 14002031, 14003031, 14005031, 14008041, 18166031] },
  { map: "昆仑神宫", area: "九层妖塔", level: "LM02_KunLun/Quest/ZoneB1_Tower/Level/Quest_ZoneB1_Tower",
    difficulties: ["inferno", "torment"], ids: [14007041] },
];

// Each tuple is the soft-reference target of the sub-mode branch, not a filename convention.
for (const [difficulty, level, actor, parkLevel, parkActor] of [
  ["heroic", "Nightmare", "Nightmare", "Hero", "Hero"],
  ["inferno", "NightmarePlus", "NightmarePlus", "Nightmare", "Night"],
  ["torment", "NightmarePlus", "Torture", "Hard", "Torture"],
] as const) {
  const difficulties = [difficulty];
  DIFFICULTY_WAVES.push(
    { map: "黑暗复活节", area: "巴黎1区", difficulties,
      level: easter + "Paris_1/Quest_1_Paris1_DarkEaster_" + level,
      mission: { blueprint: "BP_DarkEaster_Paris_1", actor: `BPP_BombDefendWaves_${actor}_Template12` },
      ids: [11203051, 18104031, 18105031, 18162031] },
    { map: "黑暗复活节", area: "巴黎2区", difficulties,
      level: easter + "Paris_2/Quest_2_Paris2_DarkEaster_" + level,
      mission: { blueprint: "BP_DarkEaster_Paris_2", actor: `BPP_Survival_${actor}_Template10` },
      ids: [18103041, 18104031, 18107041, 18124041], presets: { 18107041: "Common-RM/RMNurse_ABTest" } },
    { map: "黑暗复活节", area: "凯旋门", difficulties,
      level: easter + "Triumph/Quest_4_Triumph_DarkEaster_" + level,
      mission: { blueprint: "BP_DarkEaster_Triumph_1", actor: `BPP_BombDefendWaves_${actor}_Template7` },
      ids: [18103041, 18104031, 18107041, 18108041, 18110031, 18124041], presets: { 18110031: "Common-RM/RMMozzie" } },
    { map: "大都会x灵笼", area: "工厂", difficulties,
      level: lingc + "Quest_MetroLingc_IndustrialPark_" + parkLevel,
      mission: { blueprint: "BP_MetroLingc_IndustrialPark", actor: "BPP_Survival_Template-L3-" + parkActor },
      ids: [14502031] },
  );
}

export const presetPrefix = "NZM/Content/AIBehavior/DungeonAI/EnemyData/";
// Only these presets are absent from the local JSON export. --verify-levels reads
// their AISpawnProperty.AICharacterClass from the mounted official assets as well.
export const mountedPresets: Record<string, string> = {
  "Common-LC/LCChild": "LC/14502031_LCChild/BP_AIChar_14502031_LCChild",
  "Common-LC/LCSnakeDog_Balanced": "LC/14507031_LCSnakeDog/BP_AIChar_14507031_LCSnakeDog",
  "Common-LC/LCSnakeDog_Attacker_LodSettingChanged": "LC/14507031_LCSnakeDog/ReSkin/BP_AIChar_14507033_LCSnakeDog_LodSettingChanged",
  "Common-RM/RMNurse_ABTest": "Remake/18107041_RMNurse/BP_AIChar_18107041_RMNurse",
};

export function spawnEvidence(wave: DifficultyWave, difficulty: WaveDifficulty, id: number) {
  const subMode = WAVE_DIFFICULTIES[difficulty];
  const selector = `EDungeonDifficultyLevel::${subMode.name} (${subMode.id})`;
  const branch = wave.mission
    ? `${wave.mission.blueprint} ${selector} → BppQuest ${wave.level}:${wave.mission.actor}`
    : `${wave.level} DungeonDifficultyLevels 含 ${selector}`;
  return `${branch} → ${wave.presets?.[id] ?? PRESETS[id]} → NPCAttributeID ${id}`;
}
type Asset = {
  Type: string;
  Name: string;
  SuperStruct?: { ObjectPath: string };
  Properties?: { AISpawnProperty?: { AICharacterClass?: { ObjectPath: string } }; NPCAttributeID?: number };
};
function readAsset(objectPath: string): Asset[] {
  if (!objectPath.startsWith("NZM/Content/AIBehavior/") || objectPath.includes("..")) throw new Error("Unexpected AI asset path");
  return JSON.parse(fs.readFileSync(path.join("refs/Exports", objectPath.split(".")[0] + ".json"), "utf8"));
}

export function checkPresetIds() {
  const aliases = DIFFICULTY_WAVES.flatMap(wave => Object.entries(wave.presets ?? {}));
  for (const [id, preset] of [...Object.entries(PRESETS), ...aliases]) {
    let actor = mountedPresets[preset] ? "NZM/Content/AIBehavior/" + mountedPresets[preset]
      : readAsset(presetPrefix + preset).find(o => o.Type === "NZAISpawnPresetData")
        ?.Properties?.AISpawnProperty?.AICharacterClass?.ObjectPath;
    let attribute: number | undefined;
    const seen = new Set<string>();
    while (actor && !seen.has(actor)) {
      seen.add(actor);
      const bp = readAsset(actor);
      attribute = bp.find(o => o.Name.startsWith("Default__"))?.Properties?.NPCAttributeID;
      if (attribute !== undefined) break;
      actor = bp.find(o => o.Type === "BlueprintGeneratedClass")?.SuperStruct?.ObjectPath;
    }
    if (attribute !== Number(id)) throw new Error(`Unknown or changed NPCAttributeID: ${preset} -> ${attribute}`);
  }
}

export function verifyQuestPresets(quest: QuestPresets | DifficultyWave, data: unknown) {
  const wave = "difficulties" in quest ? quest : undefined;
  const actor = wave?.mission?.actor;
  const selected = actor && Array.isArray(data) ? data.filter(o => o.Name === actor) : data;
  if (actor && (!Array.isArray(selected) || selected.length !== 1)) throw new Error(`Unknown wave actor: ${actor}`);
  for (const difficulty of wave?.difficulties ?? [undefined]) {
    const tag = difficulty ? "EDungeonDifficultyLevel::" + WAVE_DIFFICULTIES[difficulty].name : undefined;
    const positive = positivePresets(selected, tag, !!actor);
    for (const id of quest.ids) {
      const preset = wave?.presets?.[id] ?? PRESETS[id];
      if (!positive.has(preset)) throw new Error(`No positive spawn preset: ${quest.level}/${difficulty}/${id}`);
    }
  }
}

function positivePresets(data: unknown, tag?: string, selectedActor = false) {
  const positive = new Set<string>();
  function visit(value: unknown, key: string, scoped: boolean) {
    if (!value || typeof value !== "object") return;
    if (tag && "DungeonDifficultyLevels" in value) {
      if (!Array.isArray(value.DungeonDifficultyLevels) || !value.DungeonDifficultyLevels.includes(tag)) return;
      scoped = true;
    }
    if (scoped && Array.isArray(value) && (key === "AIPropertiesArray" || key === "AIProperties")) {
      for (const item of value) {
        const ref: string | undefined = key === "AIPropertiesArray" && item.SpawnRatio > 0
          ? item.AISpawnPresetData?.ObjectPath
          : key === "AIProperties" && item.Value > 0 && typeof item.Key === "string"
            ? item.Key.match(/^NZAISpawnPresetData'([^']+)'$/)?.[1] : undefined;
        if (ref?.startsWith(presetPrefix)) positive.add(ref.slice(presetPrefix.length).split(".")[0]);
      }
    }
    for (const [name, child] of Object.entries(value)) visit(child, name, scoped);
  }
  visit(data, "", !tag || selectedActor);
  return positive;
}

export function presetEvidence(quest: QuestPresets, id: number) {
  return `${quest.level} → ${PRESETS[id]} → NPCAttributeID ${id}；仅确认区域预设，具体难度与波次待核实`;
}
