/**
 * Reviewed placements in the normal hunter quest sublevels. Names without a localized
 * identity are short descriptions of the actor/mesh. Never identify an object by ID alone.
 * Paths are relative to Maps/ and Blueprints/GPE/Units/ in the local client.
 */
export interface Placement {
  title: string;
  id: number;
  blueprint: string;
  /** The placed actor overrides its class default. */
  override?: boolean;
  /** A placed spawner references this object's class instead of carrying its HP. */
  spawner?: string;
  /** For retired classes only, the placed actor still has NZHealthData and an explicit ID. */
  retired?: boolean;
}
export interface SceneLevel {
  map: string;
  area: string;
  level: string;
  objects: Placement[];
}

const common = "Common/Breakable/HealthBased/";
const sakura = "LM03_SakuraAbyss/Mission/BlueprintLoad/";
const prison = "L07_DemonPrison/Quest/Level/";
const ling = "LC01_MetroLingc/Quest/Level/";
const beacon = { title: "康普尼信标", id: 18000030, blueprint: "Custom/HuntingGround/BP_GPE_Unit_CompanyDefenseBeacon", override: true };
const mana = { title: "玛娜之花", id: 18000018, blueprint: "Special/LingCage/BP_GPE_Unit_BRK_FlowerMana", override: true };
const spore = { title: "感染孢子", id: 18000017, blueprint: common + "BP_GPE_Unit_HealthBRK_Weakness_InfectionSpore", override: true };
const daruma = { title: "达摩扭蛋机", id: 18000019, blueprint: common + "DarumaMachine/BP_GPE_Unit_HealthBRK_DarumaMachine", override: true };

export const LEVELS: SceneLevel[] = [
  { map: "冰点源起", area: "英灵殿", level: "LM01_Iceland/Quest/Area_D/Level/DynamicActor_Iceland_Area_D", objects: [beacon] },
  { map: "昆仑神宫", area: "九层妖塔", level: "LM02_KunLun/Mission/BlueprintLoad/ZoneB1_Tower/DynamicActor_ZoneB1_Tower", objects: [
    { title: "妖塔母体", id: 18000021, blueprint: common + "BP_GPE_Unit_HealthBRK_Demonbody", override: true },
    { title: "妖塔子体", id: 18000020, blueprint: common + "BP_GPE_Unit_HealthBRK_Demonbody_Child", override: true },
  ] },
  { map: "樱之渊", area: "京都市区", level: sakura + "ZoneA/DynamicActor_ZoneA", objects: [
    { title: "自动售货机", id: 18000010, blueprint: common + "BP_GPE_Unit_HealthBRK_VendingMachine" },
    { title: "拦路藤蔓", id: 18000017, blueprint: common + "SakuraAbyss/BP_GPE_Unit_HealthBRK_Vine_A1", override: true },
  ] },
  { map: "樱之渊", area: "达摩寺", level: sakura + "ZoneB1/DynamicActor_ZoneB1", objects: [
    daruma,
    { title: "拦路藤蔓", id: 18000010, blueprint: common + "SakuraAbyss/BP_GPE_Unit_HealthBRK_Vine_B1", override: true },
  ] },
  { map: "樱之渊", area: "达摩寺", level: sakura + "ZoneB1/DynamicActor_ZoneB1_2", objects: [
    daruma,
    { title: "太鼓", id: 18000017, blueprint: common + "BP_GPE_Unit_HealthBRK_Taiko", override: true },
  ] },
  { map: "樱之渊", area: "傀儡神社", level: sakura + "ZoneB2/DynamicActor_ZoneB2", objects: [
    { title: "傀儡线机关", id: 18000017, blueprint: "Common/Trap/Others/BP_GPE_Unit_Trap_PuppetStrings", override: true },
  ] },
  { map: "樱之渊", area: "生命之树核心", level: sakura + "ZoneC/DynamicActor_ZoneC", objects: [
    { title: "藤蔓屏障", id: 18000017, blueprint: common + "SakuraAbyss/BP_GPE_Unit_HealthBRK_Vine_Barrier", override: true },
    { title: "屏障节点", id: 18000010, blueprint: common + "SakuraAbyss/MultiNodeBarrier/BP_GPE_Unit_HealthBRK_Vine_BarrierNode", override: true },
  ] },
  { map: "销金之城", area: "醉巷沉金", level: "LM04_RobMoney/Mission/BlueprintLoad/LD_DynamicActor_RobMoney_A", objects: [
    { title: "酒瓶", id: 18000017, blueprint: "BP_GPE_Unit_HealthBRK_Winebottle", override: true, retired: true },
  ] },
  { map: "禁魔岛", area: "跨海公路", level: prison + "A/Dynamic_Bridge_DemonPrison", objects: [
    { title: "障碍桶", id: 18000010, blueprint: "Special/DemonPrison/BP_GPE_Unit_BRK_DemonPrison" },
  ] },
  { map: "禁魔岛", area: "生化工厂", level: prison + "C/Dynamic_Factory_DemonPrison", objects: [
    { title: "矿石", id: 18000010, blueprint: "Special/DemonPrison/BP_GPE_Unit_BRK_DemonPrison_Factory1" },
    { title: "矿石", id: 18000010, blueprint: "Special/DemonPrison/BP_GPE_Unit_BRK_DemonPrison_Factory2" },
    { title: "空投货箱", id: 18000011, blueprint: "Special/DemonPrison/BP_GPE_DemonPrison_PlaneBox", spawner: "Special/DemonPrison/BP_GPE_DemonPrison_PlaneSpline" },
  ] },
  { map: "禁魔岛", area: "地下工事", level: prison + "D/Dynamic_Arena_DemonPrison", objects: [beacon] },
  { map: "朔望计划", area: "破碎飞船带", level: "LM05_SpaceHorror/Mission/BlueprintLoad/ZoneB2/DynamicActor_ZoneB2", objects: [
    { title: "变异瘤体", id: 18000015, blueprint: "Special/SpaceHG/B2/BP_GPE_Unit_HealthBRK_TumorB2" },
  ] },
  { map: "朔望计划", area: "斯格明石陨落", level: "LM05_SpaceHorror/Mission/BlueprintLoad/ZoneC/DynamicActor_ZoneC_1_CommandRoom", objects: [beacon] },
  { map: "大都会x灵笼", area: "博物馆", level: ling + "DynamicActor_LC01_MetropoLingc_Museum", objects: [
    mana, spore,
    { title: "垃圾桶", id: 18000019, blueprint: common + "BP_GPE_Unit_HealthBRK_GarbageCan", override: true },
  ] },
  { map: "大都会x灵笼", area: "工厂", level: ling + "DynamicActor_LC01_MetropoLingc_IndustrialPark", objects: [mana, spore] },
  { map: "大都会x灵笼", area: "花萼兽", level: "LC01_MetroLingc/Quest/ReLevel/D2_LingLong/Dynamic_LingLong_MetropoLingc", objects: [
    mana,
    { title: "可破坏障碍", id: 18000010, blueprint: common + "BP_GPE_Unit_HealthBRK_LingLong" },
  ] },
];

const spider = "Remake/18403071_RMSpiderQueen/Ability/";
const flower = "Remake/18411071_RMBossFlowerJP/Ability/";
const worm = "CPN/18463071_CPNMechWorm/Ability/Vibrator/";
const cosmos = "SW/14502071_SWColorOfCosmos/Ability/AtomSkill/ProjectileAttack/";
const charger = "Remake/98301061_RMTubeMan/";

// The property is significant. For example, the vine has a separate, unrelated AIAttributeID.
export const PROFILE_OBJECTS = [
  [18803031, spider + "SpiderSilkDrag/BP_SilkNode", "AIAttributeID"],
  [18803032, spider + "AirCombat/BP_SilkNode_AirCombat", "AIAttributeID"],
  [18804031, "Remake/18303061_RMBrutusB/Ability/BPProj_BrutusBarrel_ToPlayer", "ProjectileHealthAttributeID"],
  [18808071, "KL/14018071_KLCatfishKing/Weapon/BP_DirtyBubbleBullet", "ProjectileAttributeID"],
  [18411073, flower + "VineRoll/BP_RMBossFlowerJP_Tumbleweed", "HealthID"],
  [18411074, flower + "Summon/BP_RMBossFlower_SummonedVine", "HealthAttributeID"],
  [18422173, "Remake/18422171_RMBossJessDPP1/Ability/Sculpture/BP_AIChar_JessSculpture", "NPCAttributeID"],
] as const;

export const ABILITY_OBJECTS = [
  { id: 18801071, owner: 18463071, blueprint: worm + "BPProj_MechWormVibrator", field: "ProjectileAttributeID", ability: worm + "GA_MechWorm_SummonVibrator" },
  { id: 18802071, owner: 14502071, blueprint: cosmos + "BP_Proj_COC_EnergyBall", field: "ProjectileAttributeID", ability: cosmos + "GA_SWColorOfCosmos_EnergyBallAttackWave" },
  { id: 18802031, owner: 18301061, blueprint: charger + "Device/BP_TubeManCharger", field: "AIAttributeID", ability: charger + "Ability/GA_RMTubeMan_InteractWithOneCharger" },
];

export const BOSS_VARIANTS = [
  { primary: 18406071, other: 18407071, labels: ["扇", "伞"], classes: ["RMBossGeishaFan", "RMBossGeishaSan"] },
  { primary: 18421171, other: 18421172, labels: ["黑", "白"], classes: ["RMBossTwinsBlackDP", "RMBossTwinsWhiteDP"] },
];
