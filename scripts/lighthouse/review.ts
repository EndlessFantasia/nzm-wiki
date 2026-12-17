/** Reviewed S4.5 Lighthouse semantics. Values are read through the supplied evidence accessors. */
export interface LighthouseEvidenceReader {
  percent(row: string, field?: "base" | "coefficient"): string;
  cdo(id: string, field: string): number;
  buff(name: string, field: string): number;
  constant(id: string, call: string, value: number): number;
  call(id: string, offset: number, call: string, parameter: number, expected: number): number;
  value(table: string, row: string, field: string): number;
  property(asset: string, name: string, field: string): unknown;
  damage(row: string): string;
}

export function reviewLighthouse(v: LighthouseEvidenceReader) {
  const p = v.percent;
  return {
    cards: {
      "1317131001": () => `命中非弱点时，有${v.cdo("1317131001", "Probability") * 100}%概率按弱点结算。`,
      "1317132001": () => `近距离伤害+${p("130032001_1_0")}。`,
      "1317133001": () => `远距离伤害+${p("130033001_1_0")}。`,
      "1317134001": () => `提升生命上限；生命值高于${v.call("1317134001", 455, "Greater_FloatFloat", 1, 10)}时，每${v.cdo("1317134001", "LoopTimer")}秒扣除${v.value("DataTables/numerical_config_composite.json", "112044001_1", "HpCalBase")}点生命值。`,
      "1317135001": () => `每造成${v.constant("1317135001", "EqualEqual_IntInt", 20)}次伤害或受到伤害时，获得${v.cdo("1317135001", "AddChargeRatio")}%武器技能能量。`,
      "1317136001": () => `射线类武器暴击时产生一次跳弹，沿用当前武器的模拟射击结算，冷却${v.cdo("1317136002", "CoolDownTimer")}秒。`,
      "1317137001": () => `每命中弱点${v.call("1317137002", 1181, "GreaterEqual_IntInt", 1, 5)}次发射飞刃，冷却${v.cdo("1317137002", "CooldownDuration")}秒；飞刃可弹射${v.property("Weapon/Data/Hidden/Hidden_20019000001_null_KUWU/BP_KUWU_Projectile.json", "NZProjectileBouncingEnemy_GEN_VARIABLE", "BounceNum")}次，基础伤害为${v.damage("121900101_1")}%攻击力。`,
      "1317138001": () => `每${v.cdo("1317138001", "LoopTimer")}秒标记场上生命值最高的目标；命中标记目标${v.constant("1317138001", "EqualEqual_IntInt", 5)}次触发冲击环，造成${v.damage("112044002_1")}%攻击力的技能伤害。`,
      "1317139001": () => `使用技能时连接前方目标，持续${v.call("1317139001", 635, "AddInfectedCharacter", 5, 12)}秒；伤害传递比例为${v.value("DataTables/AlwaysCook/DT_InfectionConfig.json", "Buff_Rogue_1317139001", "DamageShareRatio") * 100}%。`,
      "1317140001": () => `每击杀${v.constant("1317140001", "EqualEqual_IntInt", 20)}个目标，全伤害+${p("130040001_1_0")}，持续${v.buff("Buff_Rogue_1317140001", "Duration")}秒。`,
      "1317141001": () => {
        const duration = v.buff("Buff_Rogue_1317141001", "Duration");
        if (duration !== v.call("1317141001", 728, "Delay", 1, 5)) throw new Error("Recheck immune death duration");
        return `免疫死亡${duration}秒，期间全伤害+${p("130041001_1_0")}，效果结束${v.call("1317141001", 68, "Delay", 1, 120)}秒后重新激活。`;
      },
      "1317142001": () => `全伤害+${p("130042002_1_0")}，伤害抗性${p("130042001_1_0")}。`,
      "1317143001": () => `命中弱点获得${v.cdo("1317143001", "AddGold")}金币；暴击额外获得${v.cdo("1317143001", "ExtraGold")}金币。`,
      "1317144001": () => `消耗金币时，有${v.cdo("1317144001", "Probability") * 100}%概率返还。`,
      "1317145001": () => `拾取道具时产生冲击环，造成${v.damage("112044003_1")}%攻击力的技能伤害。`,
      "1317146001": () => `拾取道具时，每层卡片效果发射2枚跟踪导弹，每枚造成${v.damage("112044004_1")}%攻击力的技能伤害。`,
      "1317147001": () => `击杀带有火焰、寒冷、腐蚀或电弧异常的目标，叠加对应元素伤害，每层+${p("130047001_1_0")}；各元素初始上限${v.buff("Buff_Rogue_1317147001", "StackLimitCount")}层，至少${v.call("1317147001", 4696, "GreaterEqual_IntInt", 1, 2)}种元素达到层数上限后，提高四种元素的层数上限。`,
      "1317148001": () => `切换武器时，为被换下的武器补满弹匣；手持武器弹匣前半段子弹的射击和爆炸伤害+${p("130048001_1_0")}，换弹后失效。`,
    } satisfies Record<string, () => string>,
    bonds: {
      // MaxHealth/B2 has no reviewed formula; retain the mechanism without copying its prose percentage.
      "1378030220_1": () => `提高生命上限，治疗效果+${p("112031019_1_1")}。`,
      "1378030520_1": () => `护盾或生命值降低时释放冲击环，造成${v.damage("112044101_1")}%攻击力的技能伤害，冷却${v.cdo("1378030520", "CooldownDuration")}秒。`,
      "1378030530_1": () => `按当前生命值计算，每满${v.call("1378030530", 497, "Divide_FloatFloat", 1, 50)}点，伤害提高${p("112041170_1_0", "coefficient")}，冲击环伤害额外提高${p("112041171_1_0", "coefficient")}。`,
      "1378030540_1": () => `提升生命上限，停止护盾自动回复；生命未满时持续回复。每次生命值降低，伤害提高${p("112041181_1_0", "coefficient")}，冲击环伤害额外提高${p("112041182_1_0", "coefficient")}，最多叠加${v.buff("Buff_Rogue_1378030540", "StackLimitCount")}层。`,
      "1378030550_1": () => `命中增加连击，未命中减少连击。每${v.cdo("1378030550", "ComboStreak")}次连击叠加一层增益：移速+${p("112041190_1_0")}、射速+${p("112041190_1_1")}，最多${v.buff("Buff_Rogue_1378030550", "StackLimitCount")}层，持续${v.buff("Buff_Rogue_1378030550", "Duration")}秒。`,
      "1378030560_1": () => `累计${v.cdo("1378030560", "ComboStreak")}次连击，获得战术道具「联盟千岁」；命中弱点额外增加连击。`,
      "1378030570_1": () => "根据最高连击数调整单次伤害结算系数。",
      "1378030580_1": () => `武器技能充能速度+${p("112041220_1_0")}，武器技能伤害+${p("112041221_1_0")}。`,
      "1378030590_1": () => "提升主、副武器的技能充能上限；技能结束并恢复可充能状态后，按累计释放次数返还技能充能。",
      "1378030600_1": () => `武器技能可以暴击，暴击率使用自身暴击率，技能攻击力提升${p("112041240_1_0")}。`,
      "1378030610_1": () => `金币获得效率+${p("112041250_1_0")}。`,
      "1378030620_1": () => `每波次结束，获得当前金币${v.call("1378030620", 184, "Multiply_IntFloat", 1, 0.2) * 100}%的利息，向下取整。`,
      "1378030630_1": () => `金币超过${v.constant("1378030630", "GreaterEqual_IntInt", 10000)}时，每多出${v.constant("1378030630", "Divide_FloatFloat", 1000)}金币，全伤害提高${p("112041270_1_0", "coefficient")}。`,
    } satisfies Record<string, () => string>,
  };
}
