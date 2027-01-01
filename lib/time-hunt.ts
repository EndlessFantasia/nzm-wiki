import codex from "@/data/time-hunt/codex.json";
import drops from "@/data/collections/drops.json";
import summons from "@/data/summons.json";
import { itemHref, type DropSource } from "./collection-catalog";
import { formatNumModifierValue } from "./num-modifier";
import { NUM_MODIFIER_RESOLVER } from "./num-modifier-data";
import { mapArt, mapName } from "./records/model";

export const TIME_HUNT_ROTATION = codex.rotation;
const turrets = summons.summons.find(summon => summon.id === "spacetime-turrets");
export const TIME_HUNT_SKILLS = codex.skills.map(skill => {
  const mechanic = turrets?.mechanics.find(m => "link" in m && m.link?.href === `/time-hunt#skill-${skill.id}`);
  const summonHref = turrets && mechanic
    ? `/posts/summons?summon=${turrets.id}&section=${mechanic.id}#summon-${turrets.id}-${mechanic.id}`
    : null;
  return { ...skill, summonHref };
});
type Treasure = typeof codex.treasures.rows[number];
const params = codex.treasures.params;
const percent = (n: number) => formatNumModifierValue(n, "percent");

// 同一属性的各等级可能共用一套行序号。用等级和属性定位，不能把描述里的序号拼成行键。
function treasureEffect({ mge, level, id }: Treasure) {
  function value(modifier: number, attribute: string) {
    const rows = NUM_MODIFIER_RESOLVER.getRowsById("lc", modifier)
      .filter(row => row.level === level && row.attributeName.endsWith("." + attribute));
    const [row] = rows;
    if (rows.length !== 1 || row.operation !== "B1" || row.coefficient !== 0) {
      throw new Error(`时空追猎宝藏 ${id} 的 ${modifier} / ${attribute} 需要复核`);
    }
    return NUM_MODIFIER_RESOLVER.resolveValue({ row: row.key, field: "base" }, "signed-percent");
  }
  const damage = (modifier: number) => value(modifier, "AllDamageRatio").text;
  const critical = (modifier: number) =>
    [value(modifier, "CriticalRatio").text, value(modifier, "CriticalDamageRatio").text];
  switch (mge) {
    case 1501102001: return `移动速度 ${value(190370021, "SpeedScale").text}`;
    case 1501100001: return `枪械伤害 ${value(190370011, "WeaponDamageRatio").text}`;
    case 1501124001: return `伤害 ${damage(190370071)}`;
    case 1501125001: return `伤害 ${damage(190370081)}`;
    case 1501126001: return `伤害 ${damage(190370091)}`;
    case 1501127001: return `伤害 ${damage(190370101)}`;
    case 1501128001: return `伤害 ${damage(190370111)}`;
    case 1501129001: return `伤害 ${damage(190370121)}`;
    case 1501130001: return `伤害 ${damage(190370191)}`;
    case 1501131001: return `伤害 ${damage(190370201)}`;
    case 1501132001: return `治疗效果 ${value(190370211, "ActiveHealRatio").text}`;
    case 1501133001:
    case 1501134001:
    case 1501135001: {
      const [rate, bonus] = critical({ 1501133001: 190370221, 1501134001: 190370231, 1501135001: 190370251 }[mge]);
      return `暴击率 ${rate}，暴击伤害 ${bonus}`;
    }
    case 1501162001: return `装置持续时间增加 ${percent(params.durationBonus)}。`;
    case 1501180001: {
      const ratio = value(190370181, "DamageBearRatio").value;
      return `轰炸命中后，目标受到的伤害提高 ${percent(-ratio)}，持续 ${params.vulnerabilityDuration} 秒。`;
    }
    case 1501161001: return "提高炮塔的生命上限（具体幅度待实测）。";
    case 1501163001: return `装置生效范围增加 ${percent(params.rangeBonus)}。`;
    case 1501181001: return `击杀敌人时，榴弹轰炸和电磁轰炸获得 ${percent(params.bombCharge)} 充能。`;
    case 1501182001: return `轰炸伤害 ${damage(190370262)}，但释放轰炸后自身承伤也会提高（具体幅度待实测）。`;
    case 1501183001: return `使用轰炸后，每层轰炸伤害 ${damage(190370271)}，持续 ${params.chainDuration} 秒，最多叠加 ${params.chainLimit} 层。`;
    case 1501184001: return `射击或近战命中时，修复装置获得 ${percent(params.repairCharge)} 充能，每 ${params.repairCooldown} 秒最多触发一次。`;
    case 1501185001: return `护罩范围内友方的枪械伤害 ${value(190370281, "WeaponDamageRatio").text}，多个护罩不叠加。`;
    case 1501186001: return `放置时为 ${params.shieldRadius} 米内的友方提供 ${params.shieldPoints} 点临时护盾，持续 ${params.shieldDuration} 秒。`;
    case 1501187001: {
      const [rate, bonus] = critical(190370301);
      return `部署时炮塔初始生命值为上限的 ${percent(1 - params.turretHealthCost)}，但暴击率 ${rate}，暴击伤害 ${bonus}。`;
    }
    case 1501188001: return `炮塔生命值不高于 ${percent(params.turretThreshold)} 时，伤害 ${damage(190370311)}。`;
    case 1501189001: return `炮塔被摧毁或回收时，返还同类炮塔 ${percent(params.turretRefund)} 充能。`;
    case 1501190001: return `有哨卫跟随时，击杀敌人获得的战术金币增加 ${percent(params.droneBonus)}。`;
    case 1501191001: return `立即获得 ${params.coins} 战术金币，击杀敌人获得的战术金币减少 ${percent(-params.coinPenalty)}。`;
    default: throw new Error(`未处理时空追猎宝藏 ${id} / ${mge}`);
  }
}

export const TIME_HUNT_TREASURES = [...new Set(codex.treasures.rows.map(t => t.mge))].map(mge => {
  const rows = codex.treasures.rows.filter(row => row.mge === mge);
  const [{ id, name, appliesTo, target }] = rows;
  const skills = TIME_HUNT_SKILLS.filter(skill =>
    appliesTo.includes(target === "TacticalClass" ? skill.classId : skill.id));
  const group = skills[0]?.group ?? "角色";
  return {
    id, name, group, skillIds: skills.map(skill => skill.id),
    target: target === "TacticalSkill" ? skills.map(skill => skill.name).join("、") : group,
    tiers: rows.map(row => ({
      id: row.id, quality: row.quality, limit: row.limit, effect: treasureEffect(row),
    })),
  };
});

export const TIME_HUNT_MAPS = codex.maps.map(map => {
  const items = drops.flatMap(item => {
    const sources: DropSource[] = item.sources;
    const difficulties = map.difficulties.filter(({ name }) =>
      sources.some(s => !s.historical && s.map === map.name && s.difficulty === name));
    return difficulties.length ? [{
      name: item.name, href: itemHref("drops", item.id), difficulty: difficulties.map(d => d.name).join("、"),
    }] : [];
  });
  return { ...map, image: mapArt(map.id), alias: mapName(map.id), items };
});
