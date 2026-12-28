import fs from "node:fs";
import path from "node:path";

const PRESETS: Record<number, string> = {
  18101031: "Common-RM/RMAggressDog",
  18103041: "Common-RM/RMFatBoy",
  18104031: "Common-RM/RMZombie",
  18105031: "Common-RM/RMPoison",
  18106031: "Common-RM/RMBunny",
  18108041: "Common-RM/RMChaser",
  18109031: "Common-RM/RMSuicideSpiderSpline",
  18110031: "Common-RM/RMMozzieLand",
  18117031: "Common-RM/RMDeathScythe",
  18122031: "Common-RM/RMMiner",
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
  18160041: "Common-CPN/CPN_WeakFrostGiant_Fire_New",
  18161041: "Common-CPN/CPN_WeakFrostGiant_Ice_New",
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

const prefix = "NZM/Content/AIBehavior/DungeonAI/EnemyData/";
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
  for (const [id, preset] of Object.entries(PRESETS)) {
    const data = readAsset(prefix + preset).find(o => o.Type === "NZAISpawnPresetData");
    let actor = data?.Properties?.AISpawnProperty?.AICharacterClass?.ObjectPath;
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

export function verifyQuestPresets(quest: QuestPresets, data: unknown) {
  const positive = new Set<string>();
  function visit(value: unknown, key: string) {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value) && (key === "AIPropertiesArray" || key === "AIProperties")) {
      for (const item of value) {
        const ref: string | undefined = key === "AIPropertiesArray" && item.SpawnRatio > 0
          ? item.AISpawnPresetData?.ObjectPath
          : key === "AIProperties" && item.Value > 0 && typeof item.Key === "string"
            ? item.Key.match(/^NZAISpawnPresetData'([^']+)'$/)?.[1] : undefined;
        if (ref?.startsWith(prefix)) positive.add(ref.slice(prefix.length).split(".")[0]);
      }
    }
    for (const [name, child] of Object.entries(value)) visit(child, name);
  }
  visit(data, "");
  for (const id of quest.ids) {
    if (!positive.has(PRESETS[id])) throw new Error(`No positive spawn preset: ${quest.level}/${id}`);
  }
}

export function presetEvidence(quest: QuestPresets, id: number) {
  return `${quest.level} → ${PRESETS[id]} → NPCAttributeID ${id}；仅确认区域预设，具体难度与波次待核实`;
}
