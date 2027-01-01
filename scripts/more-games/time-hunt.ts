import assert from "node:assert/strict";
import { formatNumModifierValue } from "../../lib/num-modifier";
import summons from "../../data/summons.json";
import { icon, save, shared, table, type Asset, type Localized } from "./source";

type Parameters = { Parameters: { Name: string; Value: string | number }[] };
type Cycle = { WeekNum: number; MissionID: string; TacticalSkillList: string; TreasureList: string };
type Skill = {
  TacticalSkillName: string; TacticalSkillClass: number; Price: number[]; MaxNum: number;
  SkillId: number; Cooldown: number; DescriptionText1: string;
};
type Treasure = {
  ID: number; Name: Localized; Level: number; MaxCount: number; AffectedObject: string;
  AffectedTacticalSkill: number[]; STHBuffParams: { Params: string[] }[]; STHBuffs: string[];
};
type Mission = { MapId: number; MapSorting: number; MapName: Localized; DungeonList: string };
type Entrance = {
  PlayerGameModeConfigID: number; mode_type: Localized; dungeon_difficulty_des: Localized;
  min_team_member: number; max_team_member: number; task_goal: Localized;
  is_open: number; is_hidden: number; dungeon_affixes_id: number;
};
type Quest = {
  QuestID: number; QuestType: string; QuestName: Localized; QuestGoldReward: number;
  StarLevel: number; RecommendTacticalSkills: number[];
};
type Settlement = { HpCalBase: number; HpCalScale: number; Settlements: { TagName: string }[] };

const read = <T>(name: string) => table<T>("TimeTravelHunt/STH_" + name);
const cycles = Object.values(read<Cycle>("CycleChallenge"));
const ids = (field: "MissionID" | "TacticalSkillList" | "TreasureList") =>
  new Set(cycles.flatMap(row => row[field].split(";").map(Number)));
const numerical = table<Settlement>("numerical_config_composite");
const percent = (n: number) => formatNumModifierValue(n, "percent");

function parameter(row: Parameters, name: string) {
  const value = Number(row.Parameters.find(p => p.Name === name)?.Value);
  assert(Number.isFinite(value), `缺少参数 ${name}`);
  return value;
}

// 使用常规时空追猎的一级 PVE 参数。升级预览的文案和生存战参数均不参与计算。
function skillEffect(id: number, skill: Skill, data: Parameters) {
  const n = (name: string) => parameter(data, name);
  const radius = (name: string) => `${n(name) / 100} 米`;
  function settlement(key: number, type: string) {
    assert(skill.DescriptionText1.includes(`{GPNumericalID:${key}:`), `${id} 数值引用已改动`);
    const row = numerical[key + "_1"];
    assert(row.Settlements.some(s => s.TagName === "Numerical.SettlementType.Health." + type));
    return row;
  }
  function damage(key: number) {
    const row = settlement(key, "SkillDamage");
    assert.equal(row.HpCalBase, 0);
    return percent(row.HpCalScale);
  }
  switch (id) {
    case 100200: {
      const row = settlement(190340011, "HealthThenShieldPercentRecover");
      assert.equal(row.HpCalBase, 0);
      const interval = n("RecoverInterval");
      return `持续 ${n("DeviceDuration")} 秒，${interval === 1 ? "每秒" : `每 ${interval} 秒`}为半径 ${radius("EffectRadius")}内的友方恢复 ${percent(row.HpCalScale)} 生命值或护盾。`;
    }
    case 100202:
      return `持续 ${n("DeviceDuration")} 秒。${radius("EffectRange")}内的队员受到致命伤害时，免疫这次伤害并传送回装置旁，回满生命值。可触发 ${n("UsageTimes")} 次。`;
    case 100201:
      return `展开半径 ${radius("ShieldRadius")}的护罩，持续 ${n("DeviceDuration")} 秒。可抵挡的远程弹道伤害为自身生命值与护盾之和的 ${percent(n("ShieldHealthRatio"))}。`;
    case 100300:
      return `轰炸 ${n("NumberOfRounds")} 轮，每轮 ${n("BombsPerRound")} 枚榴弹。每枚对半径 ${radius("SingleBombDamageRadius")}内的敌人造成 ${damage(190330001)} 技能攻击力的伤害。`;
    case 100301:
      return `在半径 ${radius("StrikeRadius")}内自动索敌，打击 ${n("FireTimes")} 次，每次造成 ${damage(190330101)} 技能攻击力的单体伤害。`;
    case 100302:
      return `投下重磅炸弹，对半径 ${radius("StrikeRadius")}内的单位造成 ${damage(190330122)} 技能攻击力的范围伤害。玩家也会受到波及。`;
    case 100400: {
      const rate = summons.summons.find(s => s.id === "spacetime-turrets")?.damageSources.find(d => d.id === "judicator-shell")?.rate;
      assert(rate?.attacksPerAction && rate.intervalSeconds === n("RoundFireInterval"));
      return `炮塔每隔 ${rate.intervalSeconds} 秒发射 ${rate.attacksPerAction} 枚炮弹，每枚造成 ${damage(19032001)} 技能攻击力的范围伤害。`;
    }
    case 100401:
      return `炮塔锁定射程内最强的敌人，以激光攻击，每次造成 ${damage(19032002)} 技能攻击力的单体伤害。`;
    case 100402:
      return `炮塔向四周持续喷火，每 ${n("DamageInterval")} 秒造成 ${damage(19032003)} 技能攻击力的范围伤害。`;
    case 100500:
      return `跟随玩家射击，每轮 ${n("ShootPerRound")} 发，每发造成 ${damage(190305011)} 技能攻击力的单体伤害。`;
    case 100501:
      return `跟随玩家发射榴弹，每枚对半径 ${radius("BombRadius")}内的敌人造成 ${damage(190305021)} 技能攻击力的伤害。`;
    case 100502: {
      const row = settlement(190305031, "HealthThenShieldPercentRecover");
      assert.equal(row.HpCalScale, 0);
      return `跟随玩家，每 ${n("AttackCoolDown")} 秒为主人恢复 ${row.HpCalBase} 点生命值或护盾。`;
    }
    default: throw new Error(`未核对战术支援 ${id}`);
  }
}

async function projectSkills() {
  const order = read<{ Value: string }>("Base")[37].Value.split("|").map(Number);
  const classes = read<{ TacticalSkillClassName: string }>("TacticalSkillClassInfo");
  const config = read<Skill>("TacticalSkillConfig");
  const icons = table<{ ActiveIcon: Asset }>("GPSkillIconResourceDataTable");
  const data = table<Parameters & { ChargeNeedTime: number }>("SkillDataConfigTable_PVE");
  const selected = ids("TacticalSkillList");
  const skills = [];
  for (const id of order.filter(id => selected.has(id))) {
    const row = config[id];
    const params = data[row.SkillId + "_1"];
    assert.equal(params.ChargeNeedTime, row.Cooldown);
    assert.equal(row.Price.length, row.MaxNum);
    skills.push({
      id, name: row.TacticalSkillName, classId: row.TacticalSkillClass,
      group: classes[row.TacticalSkillClass].TacticalSkillClassName.split(" ")[0],
      icon: await icon(icons[row.SkillId].ActiveIcon, `/icons/time-hunt/${id}.webp`),
      cooldown: row.Cooldown, prices: row.Price, effect: skillEffect(id, row, params),
    });
  }
  assert.equal(skills.length, selected.size);
  return skills;
}

function projectTreasures() {
  const source = read<Treasure>("TreasureTable");
  const passives = table<{ MGE: { Id: string } }>("MGE/MGEPassiveMainTable");
  const effects = table<{ MGEClass: Asset }>("MGE/GPModularGameplayEffectTable");
  const rows = [...ids("TreasureList")].sort((a, b) => a - b).map(id => {
    const row = source[id];
    assert.equal(row.STHBuffs[0], "ESpaceTimeHuntTreasureBuff::Passive_AddMGE");
    const [mge, level] = row.STHBuffParams[0].Params;
    assert.equal(passives[`${mge}_${level}`].MGE.Id, mge);
    assert(effects[mge].MGEClass.AssetPathName.startsWith("/Game/Blueprints/Affixes/MGE/SpaceTimeHuntingMode/"));
    const target = row.AffectedObject.split("::")[1];
    assert(["Character", "TacticalClass", "TacticalSkill"].includes(target));
    return {
      id, name: row.Name.SourceString.replace(/^【.+?】/, ""), quality: row.Level,
      limit: row.MaxCount, target, appliesTo: row.AffectedTacticalSkill, mge: Number(mge), level: Number(level),
    };
  });
  const config = table<Parameters>("MGE/DT_MGEParamConfig_Main");
  const buffs = table<{ Duration: number; StackLimitCount: number }>("Buff/BuffConfigDatatableNew");
  const chain = buffs["STT_ChenReDaTie_1-3"];
  const coins = Number(source[2059].STHBuffParams[1].Params[0]);
  assert(Number.isFinite(coins));
  const params = {
    durationBonus: parameter(config[1501162001], "IncreaseProportion"),
    vulnerabilityDuration: parameter(config[1501180001], "BuffDuration"),
    rangeBonus: parameter(config[1501163001], "IncreaseProportion"),
    bombCharge: shared(["Howitzer", "Electromagnetic"].map(name => parameter(config[1501181001], name + "AddPercent"))),
    chainDuration: chain.Duration, chainLimit: chain.StackLimitCount,
    repairCharge: parameter(config[1501184001], "AddPercent"), repairCooldown: parameter(config[1501184001], "CD"),
    shieldRadius: parameter(config[1501186001], "Radius") / 100,
    shieldPoints: numerical["190370291_3"].HpCalBase, shieldDuration: buffs["STT_ZhaoHuiZhuangZhiJiaDun_1-3"].Duration,
    turretHealthCost: numerical["190370301_3"].HpCalScale,
    turretThreshold: parameter(config[1501188002], "HealthRatioThreshold"),
    turretRefund: shared(["Laser", "SentryGun", "Incinerator"].map(name => parameter(config[1501189001], name + "TurretReturnEnergyRatio"))),
    droneBonus: parameter(config[1501190001], "KillingRewardAddRatio"),
    coins, coinPenalty: parameter(config[1501191001], "KillingRewardAddRatio"),
  };
  return { rows, params };
}

function projectMaps() {
  const missions = read<Mission>("MapSelectTable");
  const quests = Object.values(read<Quest>("QuestTable"));
  const modes = table<{ SkillDataConfigTable: number }>("PlayerGameModeConfig");
  const entrances = table<Entrance>("System/Dungeon/NewEntranceInfoTable");
  const sets = Object.values(table<{ ID: number; display_affixes_list: string }>("System/Dungeon/DungeonAffixesTable"));
  const affixes = table<{ AffixDisplayName: Localized }>("AffixDataConfig");
  return [...ids("MissionID")].map(id => missions[id]).sort((a, b) => a.MapSorting - b.MapSorting).map(mission => {
    const entries = mission.DungeonList.split(";").map(id => entrances[id]);
    const difficulties = entries.map(entry => {
      assert.equal(entry.mode_type.SourceString, "时空追猎");
      assert(entry.is_open === 1 && entry.is_hidden === 0);
      assert.equal(modes[entry.PlayerGameModeConfigID].SkillDataConfigTable, 0);
      const set = sets.find(s => s.ID === entry.dungeon_affixes_id);
      assert(set);
      return { name: entry.dungeon_difficulty_des.SourceString,
        affixes: set.display_affixes_list.split(";").map(k => affixes[k].AffixDisplayName.SourceString) };
    });
    const tasks = quests.filter(q => Math.floor(q.QuestID / 1000) === mission.MapId).map(q => ({
      type: q.QuestType.split("::")[1], name: q.QuestName.SourceString.replace(/^(任务|事件|挑战)：/, ""),
      gold: q.QuestGoldReward, stars: q.StarLevel, recommended: q.RecommendTacticalSkills,
    }));
    return {
      id: mission.MapId, name: mission.MapName.SourceString,
      goal: shared(entries.map(entry => entry.task_goal.SourceString.split(",")[0].replace(/^（必要）/, ""))),
      players: shared(entries.map(entry => [entry.min_team_member, entry.max_team_member])),
      difficulties, tasks: [...new Map(tasks.map(task => [JSON.stringify(task), task])).values()],
    };
  });
}

async function main() {
  const maps = projectMaps();
  const skills = await projectSkills();
  const treasures = projectTreasures();
  const rotation = {
    weeks: shared(cycles.map(row => row.WeekNum)),
    skillCount: shared(cycles.map(row => new Set(row.TacticalSkillList.split(";")).size)),
  };
  save("data/time-hunt/codex.json", { rotation, skills, treasures, maps });
}

void main();
