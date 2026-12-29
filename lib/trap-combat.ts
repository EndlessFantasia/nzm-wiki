import type { TrapData as Trap } from "./trap-schema";
import { applicableTech, techSum, trapCosts, type TechConditions, type TechNode } from "./trap-tech";

export const TRAP_LEVELS = [1, 2, 3, 4] as const;
export type TrapLevel = typeof TRAP_LEVELS[number];
export const formatStat = (n: number) => String(Number(n.toFixed(2)));
export const percent = (n: number) => formatStat(n * 100) + "%";
export const seconds = (n: number) => Number(n.toFixed(4)) + " 秒";

export interface TrapInput {
  hits?: number;
  ticks?: number;
  beams?: number;
  interval?: number;
  group?: 1 | 2 | 4;
  links?: number;
  poisoned?: boolean;
  layers?: number;
  sustained?: boolean;
  shot?: number;
  rpm?: number;
  magazine?: number;
}

export interface Simulation {
  upgrades: number[];
  selected: TechNode[];
  conditions: TechConditions;
}

export type TrapStat = [label: string, value: string | number];
const bounded = (n: number | undefined, min: number, max: number) =>
  Number.isInteger(n) && n! >= min && n! <= max ? n! : max;
export const validMeasurement = (n: number | undefined): n is number =>
  n !== undefined && Number.isFinite(n) && n >= 0.01 && n <= 1e8;

export function simulateTrap(trap: Trap, level: TrapLevel, sim: Simulation, input: TrapInput = {}) {
  const profile = trap.profile;
  if (!profile) return null;
  const at = <T extends number | null>(v: T | T[]): T => Array.isArray(v) ? v[level - 1] : v;
  const applied = applicableTech(trap, sim.selected, sim.conditions);
  const cost = trapCosts(trap, level, sim.upgrades, applied);
  const model = profile.model;
  const attack = techSum(applied, "attack") + techSum(applied, "conditional");
  const health = profile.hp ? at(profile.hp) * (1 + techSum(applied, "health")) : null;
  const duration = techSum(applied, "duration");
  const layerLimit = techSum(applied, "poison") || 1;
  const fields: TrapStat[] = [];
  const extra: TrapStat[] = [];
  const interval = (fallback: number | null) => validMeasurement(input.interval) ? input.interval : fallback;
  // Duration bonuses do not specify the timer boundaries. Accept a measured
  // number of hits during the extended window, keeping the ordinary default.
  const extended = duration > 0 && (model.kind === "burn" || (model.kind === "shot" && !!model.duration && !!model.hits));
  const landedHits = (normal: number) => extended && validMeasurement(input.hits) && Number.isInteger(input.hits)
    ? input.hits : bounded(input.hits, 1, normal);
  const links = model.kind === "chain" ? bounded(input.links ?? 0, 0, model.links) : 0;
  // Worksheet estimates use the sum of the reviewed TD Attack bonuses.
  // Connection bonuses are also additive here as an explicit simulation assumption.
  const factor = 1 + attack + (model.kind === "chain" ? links * model.perLink : 0);
  const hit = (amount: number) => amount * factor;
  const scale = factor === 1 ? "" : ` × ${formatStat(factor)}`;
  let damage: number | null = null;
  let dps: number | null = null;
  let period: number | null = null;
  let healing: number | null = null;
  let formula = "";
  let unit = "单轮伤害";

  function cycle(amount: number, time: number | null, expression: string) {
    damage = hit(amount);
    period = interval(time);
    dps = period ? damage / period : null;
    formula = expression + scale + (period ? ` ÷ ${period}` : "");
  }

  switch (model.kind) {
    case "shot": {
      const base = at(model.damage);
      const hits = model.hits ?? 1;
      const landed = landedHits(hits);
      const time = at(model.interval);
      fields.push([hits === 1 ? "单次伤害" : "单段伤害", formatStat(hit(base))]);
      if (hits > 1) fields.push(["全中合计", formatStat(hit(base * hits))]);
      if (model.slow) fields.push(["减速", percent(at(model.slow))]);
      if (model.knockback) fields.push([model.heavy ? "轻 / 中型力度" : "轻型力度", at(model.knockback)]);
      if (model.heavy) fields.push(["重型力度", at(model.heavy)]);
      if (model.charge) fields.push(["蓄力", seconds(model.charge)]);
      if (model.duration) fields.push(["攻击时长", seconds(at(model.duration))]);
      if (model.cooldown) fields.push(["冷却", seconds(at(model.cooldown))]);
      cycle(base * landed, time, hits > 1 ? `${base} × ${landed}` : String(base));
      break;
    }
    case "burn": {
      const direct = at(model.damage);
      const dot = at(model.tick);
      const hits = landedHits(model.hits);
      const ticks = bounded(input.ticks, 0, model.ticks);
      fields.push(["喷火", `${formatStat(hit(direct))} × ${model.hits}`],
        ["灼烧", `${formatStat(hit(dot))} × ${model.ticks}`],
        ["直伤 + 一次灼烧", formatStat(hit(direct + dot))],
        ["单轮合计", formatStat(hit(direct * model.hits + dot * model.ticks))],
        ["喷火时长", seconds(model.duration)], ["冷却", seconds(model.cooldown)]);
      extra.push(["直伤 + 一次灼烧", formatStat(hit(direct + dot))]);
      cycle(direct * hits + dot * ticks, model.duration + model.cooldown,
        `(${direct} × ${hits} + ${dot} × ${ticks})`);
      break;
    }
    case "poison": {
      const direct = input.poisoned ? 0 : at(model.damage);
      const ticks = bounded(input.ticks, 0, model.ticks);
      const layers = input.poisoned ? bounded(Math.min(input.layers ?? 1, layerLimit), 1, layerLimit) : 1;
      const dot = at(model.tick);
      fields.push(["首次直伤", formatStat(hit(at(model.damage)))], ["每层毒伤", `${formatStat(hit(dot))} × ${model.ticks}`],
        ["首轮单层合计", formatStat(hit(at(model.damage) + dot * model.ticks))]);
      cycle(direct + dot * ticks * layers, model.interval, `(${direct} + ${dot} × ${ticks} × ${layers})`);
      break;
    }
    case "scan": {
      const beams = bounded(input.beams, 1, model.beams);
      const hits = bounded(input.hits, 1, model.hits);
      fields.push(["单束单次", formatStat(hit(model.damage))],
        ["三束全中", formatStat(hit(model.damage * model.hits * model.beams))],
        ["冷却", seconds(at(model.cooldown))], ["扫描约", seconds(model.duration)]);
      cycle(model.damage * hits * beams, at(model.cooldown) + model.duration,
        `${model.damage} × ${beams} × ${hits}`);
      break;
    }
    case "chain": {
      const base = at(model.damage);
      const first = hit(base);
      const second = first * model.factor;
      const third = second * model.factor;
      fields.push(["首目标", formatStat(first)], ["首跳", formatStat(second)], ["次跳", formatStat(third)],
        ["三目标合计", formatStat(first + second + third)], ["冷却", seconds(model.cooldown)]);
      cycle(base, model.interval, String(base));
      extra.push(["三目标合计 / 秒", formatStat((first + second + third) / period!)]);
      unit = "首目标伤害";
      break;
    }
    case "magnetic": {
      const repair = health! * model.heal;
      healing = repair / model.tick;
      fields.push(["单次伤害", formatStat(hit(model.damage))], ["单次修复", formatStat(repair)],
        ["每秒自修复", formatStat(healing)]);
      cycle(model.damage, model.interval, String(model.damage));
      extra.push(["每秒自修复", formatStat(healing)]);
      break;
    }
    case "mine": {
      const base = at(model.damage);
      const supply = model.refill / model.slots;
      const time = interval(model.interval)!;
      fields.push(["单枚伤害", formatStat(hit(base))], ["生成时间", seconds(model.refill)],
        ["雷位数", model.slots]);
      cycle(base, model.interval, String(base));
      const sustainable = hit(base) / Math.max(supply, time);
      extra.push(["有雷时 / 秒", formatStat(dps!)], ["并行恢复上限 / 秒", formatStat(sustainable)]);
      if (input.sustained && supply > time) {
        period = supply;
        dps = sustainable;
        formula = `${base}${scale} × ${model.slots} ÷ ${model.refill}`;
      }
      break;
    }
    case "missiles": {
      const shot = at(model.damage);
      const missile = at(model.missile);
      const count = bounded(input.hits, 0, model.count);
      const bullets = shot / model.interval;
      const salvo = missile * count;
      const volleyRate = salvo / model.charge;
      fields.push(["机枪单发", formatStat(hit(shot))], ["机枪 / 秒", formatStat(hit(bullets))],
        ["导弹单枚", formatStat(hit(missile))], ["两枚合计", formatStat(hit(missile * model.count))]);
      extra.push(["机枪 / 秒", formatStat(hit(bullets))], ["导弹 / 秒", formatStat(hit(volleyRate))]);
      period = model.charge;
      damage = hit(bullets * model.charge + salvo);
      dps = hit(bullets + volleyRate);
      unit = `${model.charge} 秒伤害`;
      formula = `(${shot} ÷ ${model.interval} + ${missile} × ${count} ÷ ${model.charge})${scale}`;
      break;
    }
    case "network": {
      const base = at(model.damage);
      fields.push(["单次射线", formatStat(hit(base))], ["小球爆炸", formatStat(hit(base * model.pair))],
        ["大球爆炸", formatStat(hit(base * model.quad))], ["爆炸冷却", seconds(model.cooldown)]);
      cycle(base, model.interval, String(base));
      unit = "单台射线伤害";
      const group = input.group ?? 1;
      if (group > 1) {
        const burst = hit(base * (group === 2 ? model.pair : model.quad)) / model.cooldown;
        extra.push(["整组爆炸 / 秒", formatStat(burst)],
          [`${group} 台全中 / 秒`, formatStat(dps! * group + burst)]);
      }
      break;
    }
    case "copy": {
      const multiplier = at(model.multiplier);
      fields.push(["武器倍率", percent(multiplier)], ["换弹", seconds(model.reload)]);
      formula = "填入武器数据后，按整匣伤害除以射击与换弹总时间估算。";
      const { shot, rpm, magazine } = input;
      if (validMeasurement(shot) && validMeasurement(rpm) && validMeasurement(magazine) && Number.isInteger(magazine)) {
        period = magazine * 60 / rpm + model.reload;
        damage = hit(shot * multiplier * magazine);
        dps = damage / period;
        unit = "整匣伤害";
        formula = `${shot} × ${multiplier} × ${magazine}${scale} ÷ (${magazine} × 60 ÷ ${rpm} + ${model.reload})`;
        extra.push(["单发伤害", formatStat(hit(shot * multiplier))]);
      }
      break;
    }
    case "decoy": {
      damage = hit(at(model.damage));
      unit = "摧毁爆炸";
      fields.push([unit, formatStat(damage)]);
      formula = `${at(model.damage)}${scale}（仅摧毁时触发）`;
      break;
    }
    case "repair": {
      const bonus = techSum(applied, "repair");
      healing = at(model.rate) * (1 + bonus);
      fields.push(["每秒维修", formatStat(healing)]);
      formula = `${at(model.rate)} × ${formatStat(1 + bonus)}`;
      break;
    }
    case "slow": {
      const slow = at(model.slow);
      const speed = 1 - slow;
      fields.push(["减速", percent(slow)], ["剩余移速", percent(speed)], ["基础持续", seconds(model.duration)]);
      extra.push(["通过时间", `${formatStat(1 / speed)} 倍`]);
      formula = `原移速 × (1 − ${percent(slow)}) = 原移速 × ${percent(speed)}`;
      break;
    }
  }
  if (health !== null) fields.push([profile.hpSource ? "配置耐久" : "耐久", formatStat(health)]);
  if (period !== null || (model.kind === "shot" && at(model.interval) === null)) {
    fields.push([model.kind === "copy" ? "整匣周期" : model.kind === "missiles" ? "蓄能周期" : "折算间隔",
      period === null ? "未记录" : seconds(period)]);
  }
  if (dps !== null || model.kind === "shot") {
    fields.push([model.kind === "network" ? "单台射线 DPS" : "对单 DPS", dps === null ? "—" : formatStat(dps)]);
  }
  fields.push(["本级花费", cost.current], ["累计金币", cost.total]);

  const summary: TrapStat = dps !== null ? [model.kind === "network" ? "单台射线 DPS" : "对单 DPS", formatStat(dps)]
    : model.kind === "slow" ? ["减速", percent(at(model.slow))]
    : model.kind === "repair" ? ["每秒维修", formatStat(healing!)]
    : model.kind === "copy" ? ["武器倍率", percent(at(model.multiplier))]
    : [unit, damage === null ? "—" : formatStat(damage)];
  return { applied, cost, attack, health, duration, extended, layerLimit, fields, extra, damage, dps, period,
    healing, formula, unit, summary };
}

export type TrapResult = NonNullable<ReturnType<typeof simulateTrap>>;
