import type { Trap } from "@/types";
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
  timing?: "start" | "notify" | "end";
  scan?: "forward" | "back" | "both";
  multiplier?: number;
  group?: 1 | 2 | 4;
  links?: number;
  poisoned?: boolean;
  layers?: number;
  sustained?: boolean;
  serial?: boolean;
  shot?: number;
  rpm?: number;
  magazine?: number;
  reload?: number;
}

export interface Simulation {
  upgrades: number[];
  selected: TechNode[];
  conditions: TechConditions;
}

export type TrapStat = [label: string, value: string | number];
const bounded = (n: number | undefined, min: number, max: number, fallback = max) =>
  n !== undefined && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
export const validMeasurement = (n: number | undefined): n is number =>
  n !== undefined && Number.isFinite(n) && n >= 0.01 && n <= 1e8;

// Immediate effects use [0, duration). A timer that waits for its first
// interval uses (0, duration]. Avoid adding a hit for floating point noise.
const immediate = (duration: number, spacing: number) => Math.ceil(duration / spacing - 1e-8);
const delayed = (duration: number, spacing: number) => Math.floor(duration / spacing + 1e-8);
const precise = (value: number) => String(Number(value.toFixed(6)));

export function simulateTrap(trap: Trap, level: TrapLevel, sim: Simulation, input: TrapInput = {}) {
  const profile = trap.profile;
  if (!profile) return null;
  const at = (v: number | number[]) => Array.isArray(v) ? v[level - 1] : v;
  const applied = applicableTech(trap, sim.selected, sim.conditions);
  const cost = trapCosts(trap, level, sim.upgrades, applied);
  const model = profile.model;
  const attack = techSum(applied, "attack") + techSum(applied, "conditional");
  const health = at(profile.hp) * (1 + techSum(applied, "health"));
  const duration = techSum(applied, "duration");
  const layerLimit = techSum(applied, "poison") || 1;
  const conflict = profile.source.levelConflict;
  const warning = conflict?.level === level
    ? `${level} 级配置存在版本差异（升级路径指向 ${conflict.row}，属性行标注为 ${conflict.embedded}），当前按升级路径估算，实际数值请以实战为准。`
    : null;
  const fields: TrapStat[] = [];
  const extra: TrapStat[] = [];
  const extended = duration > 0 && (model.kind === "burn" || (model.kind === "shot" && !!model.duration && !!model.hits));
  const activeTime = "duration" in model && model.duration ? model.duration * (1 + duration) : null;
  const links = model.kind === "chain" ? bounded(input.links, 0, model.bonuses.length, 0) : 0;
  const linkBonus = model.kind === "chain" && links ? model.bonuses[links - 1] : 0;
  // Treat tech and connection bonuses as additive. The dynamic beam scale
  // comes from a native callback, so no curve sample is assumed to be final.
  const multiplier = (model.kind === "ray" || model.kind === "network") && validMeasurement(input.multiplier)
    ? input.multiplier : 1;
  const bonusFactor = 1 + attack + linkBonus;
  const factor = bonusFactor * multiplier;
  const hit = (amount: number) => amount * factor;
  const scale = factor === 1 ? "" : ` × ${precise(factor)}`;
  let damage: number | null = null;
  let dps: number | null = null;
  let period: number | null = null;
  let healing: number | null = null;
  let formula = "";
  let unit = "单轮伤害";
  let rateLabel = "对单 DPS";
  let defaultInterval: number | null = null;
  let defaultHits = 1;
  let maxHits = 1;
  let defaultTicks = 0;
  let maxTicks = 0;
  let timing: TrapInput["timing"];

  function elapsed(normal: number) {
    defaultInterval = normal;
    return validMeasurement(input.interval) ? input.interval : normal;
  }

  function withAnimation(cooldown: number, animation: number, notify: number, initial: "end" | "start") {
    timing = input.timing === "notify" || input.timing === "start" || input.timing === "end" ? input.timing : initial;
    fields.push(["冷却时间", seconds(cooldown)], ["动作时长", seconds(animation)], ["出手耗时", seconds(notify)]);
    return cooldown + (timing === "end" ? animation : timing === "notify" ? notify : 0);
  }

  function cycle(amount: number, time: number, expression: string) {
    damage = hit(amount);
    period = time;
    dps = damage / time;
    formula = expression + scale + ` ÷ ${precise(time)}`;
  }

  switch (model.kind) {
    case "shot": {
      const base = at(model.damage);
      maxHits = model.hits ?? 1;
      // A filtered target check (laser arrow) does not prove repeated damage.
      defaultHits = model.delay !== undefined ? 1 : maxHits;
      const landed = bounded(input.hits, 1, extended ? 1e8 : maxHits, defaultHits);
      let time = at(model.interval);
      fields.push([maxHits === 1 ? "单次伤害" : "单段伤害", formatStat(hit(base))]);
      if (maxHits > 1) fields.push([model.delay !== undefined ? "最大命中段数" : "单轮段数", maxHits],
        ["单轮计入伤害", formatStat(hit(base * landed))]);
      if (model.slow) fields.push(["减速效果", percent(at(model.slow))]);
      if (model.speedModifier !== undefined) {
        fields.push(model.speedModifier < 0 ? ["减速效果", percent(-model.speedModifier)] : ["移速变化", percent(model.speedModifier)]);
      }
      if (model.slowDuration) fields.push(["减速持续", seconds(model.slowDuration)]);
      if (model.knockback) fields.push([model.heavy ? "轻 / 中型弹飞力度" : "轻型弹飞力度", at(model.knockback)]);
      if (model.heavy) fields.push(["重型弹飞力度", at(model.heavy)]);
      if (model.stun) fields.push(["眩晕时长", seconds(model.stun)]);
      if (model.knockDelay) fields.push(["弹射延迟", seconds(model.knockDelay)]);
      if (model.charge) fields.push(["蓄力时间", seconds(model.charge)]);
      if (model.delay) fields.push(["启动延迟", seconds(model.delay)]);
      if (model.spacing) fields.push(["每段间隔", seconds(model.spacing)]);
      if (activeTime) fields.push(["攻击持续", seconds(activeTime)]);
      if (model.animation && model.notify !== undefined) {
        time = withAnimation(model.cooldown ?? time, model.animation, model.notify, model.cooldown ? "end" : "start");
      } else if (model.cooldown) fields.push(["冷却时间", seconds(model.cooldown)]);
      cycle(base * landed, elapsed(time), maxHits > 1 ? `${base} × ${landed}` : String(base));
      break;
    }
    case "burn": {
      const direct = at(model.damage);
      const dot = at(model.tick);
      defaultHits = model.spacing ? immediate(model.duration, model.spacing) : 1;
      maxHits = model.spacing && !extended ? defaultHits : 1e8;
      const hits = bounded(input.hits, 1, maxHits, defaultHits);
      // Refreshes extend the same burn, without restarting its period.
      const last = model.spacing ? Math.min(activeTime!, (hits - 1) * model.spacing) : 0;
      const time = elapsed(model.cooldown);
      const window = last + model.dotDuration;
      maxTicks = immediate((hits > 1 ? activeTime! : 0) + model.dotDuration, model.tickPeriod);
      defaultTicks = window >= time ? time / model.tickPeriod : immediate(window, model.tickPeriod);
      const ticks = bounded(input.ticks, 0, maxTicks, defaultTicks);
      fields.push(["单次直伤", formatStat(hit(direct))], ["单次灼烧", formatStat(hit(dot))],
        ["喷火命中数", hits], ["灼烧次数", formatStat(ticks)], ["灼烧持续", seconds(model.dotDuration)],
        ["灼烧间隔", seconds(model.tickPeriod)], ["喷火时长", seconds(activeTime!)], ["技能冷却", seconds(model.cooldown)]);
      if (model.spacing) fields.push(["喷火间隔", seconds(model.spacing)]);
      extra.push(["直伤 + 一次灼烧", formatStat(hit(direct + dot))]);
      cycle(direct * hits + dot * ticks, time, `(${direct} × ${hits} + ${dot} × ${precise(ticks)})`);
      fields.push(["单轮合计", formatStat(damage!)]);
      break;
    }
    case "poison": {
      const direct = input.poisoned ? 0 : at(model.damage);
      const dot = at(model.tick);
      const time = elapsed(withAnimation(model.cooldown, model.animation, model.notify, "end"));
      maxTicks = immediate(model.dotDuration, model.tickPeriod);
      // When a buff is refreshed before expiry its unreset tick clock runs
      // continuously. Use the mean tick count per cycle, not two full tails.
      defaultTicks = time < model.dotDuration ? time / model.tickPeriod : maxTicks;
      const ticks = bounded(input.ticks, 0, maxTicks, defaultTicks);
      const layers = bounded(input.layers, 1, layerLimit, 1);
      fields.push(["单次直伤", formatStat(hit(at(model.damage)))], ["每层每跳", formatStat(hit(dot))],
        ["毒伤持续", seconds(model.dotDuration)], ["毒伤间隔", seconds(model.tickPeriod)],
        ["单次完整伤害", formatStat(hit(at(model.damage) + dot * maxTicks))],
        ["每轮计入跳数", formatStat(ticks)]);
      cycle(direct + dot * ticks * layers, time, `(${direct} + ${dot} × ${precise(ticks)} × ${layers})`);
      break;
    }
    case "scan": {
      const base = at(model.damage);
      const beams = bounded(input.beams, 1, model.beams);
      const forward = delayed(model.forward, model.spacing);
      const back = delayed(model.back, model.spacing);
      const go = input.scan !== "back", ret = input.scan !== "forward";
      maxHits = defaultHits = (go ? forward : 0) + (ret ? back : 0);
      const hits = bounded(input.hits, 1, maxHits);
      const wait = model.charge + at(model.cooldown);
      const time = (go ? wait + model.forward : 0) + (ret ? wait + model.back : 0);
      fields.push(["单束单次", formatStat(hit(base))], ["光束数量", model.beams], ["检测间隔", seconds(model.spacing)],
        ["去程扫描", seconds(model.forward)], ["回程扫描", seconds(model.back)],
        ["每束去程 / 回程", `${forward} / ${back}`], ["每趟蓄力", seconds(model.charge)],
        ["每趟冷却", seconds(at(model.cooldown))], ["本轮全中", formatStat(hit(base * maxHits * model.beams))]);
      cycle(base * hits * beams, elapsed(time), `${base} × ${beams} × ${hits}`);
      unit = go && ret ? "往返伤害" : "单程伤害";
      break;
    }
    case "chain": {
      const base = at(model.damage);
      const first = hit(base);
      let total = first;
      fields.push(["首目标", formatStat(first)]);
      for (let jump = 1; jump <= model.jumps; jump++) {
        const amount = first * model.factor ** jump;
        fields.push([`第 ${jump} 跳`, formatStat(amount)]);
        total += amount;
      }
      fields.push(["多目标合计", formatStat(total)], ["蓄力", seconds(model.charge)], ["冷却", seconds(model.cooldown)]);
      cycle(base, elapsed(model.interval), String(base));
      extra.push(["连接加成", percent(linkBonus)], ["多目标合计 / 秒", formatStat(total / period!)]);
      unit = "首目标伤害";
      break;
    }
    case "magnetic": {
      const repair = health * model.heal;
      const base = at(model.damage);
      healing = repair / model.tick;
      fields.push(["单次伤害", formatStat(hit(base))], ["单次修复", formatStat(repair)],
        ["脱战恢复延迟", seconds(model.delay)], ["恢复间隔", seconds(model.tick)],
        ["每秒自修复", formatStat(healing)], ["动作冷却", seconds(model.animCD)]);
      cycle(base, elapsed(withAnimation(model.interval, model.animation, model.notify, "start")), String(base));
      extra.push(["每秒自修复", formatStat(healing)]);
      break;
    }
    case "mine": {
      const base = at(model.damage);
      const time = elapsed(model.interval);
      const parallel = Math.max(model.refill / model.slots, time);
      const serial = Math.max(model.refill, time);
      fields.push(["单枚伤害", formatStat(hit(base))], ["发射间隔", seconds(model.interval)], ["技能冷却", seconds(model.cooldown)],
        ["补雷时间", seconds(model.refill)], ["备雷上限", model.slots]);
      cycle(base, input.serial ? serial : input.sustained ? parallel : time, String(base));
      extra.push(["满雷 DPS", formatStat(hit(base) / time)], ["并行补雷 DPS", formatStat(hit(base) / parallel)],
        ["依次补雷 DPS", formatStat(hit(base) / serial)]);
      break;
    }
    case "missiles": {
      const shot = at(model.damage);
      const missile = at(model.missile);
      const count = bounded(input.hits, 0, model.count);
      const bullets = shot / model.interval;
      const salvo = missile * count;
      const volleyRate = salvo / model.charge;
      fields.push(["机枪单发", formatStat(hit(shot))], ["机枪间隔", seconds(model.interval)],
        ["机枪 / 秒", formatStat(hit(bullets))], ["导弹单枚", formatStat(hit(missile))],
        ["导弹全中", formatStat(hit(missile * model.count))]);
      extra.push(["机枪 / 秒", formatStat(hit(bullets))], ["导弹 / 秒", formatStat(hit(volleyRate))]);
      period = model.charge;
      damage = hit(bullets * model.charge + salvo);
      dps = damage / period;
      unit = `${model.charge} 秒伤害`;
      formula = `(${shot} ÷ ${model.interval} + ${missile} × ${count} ÷ ${model.charge})${scale}`;
      break;
    }
    case "ray": {
      const base = at(model.damage);
      const spacing = validMeasurement(input.interval) ? input.interval : null;
      unit = "单束单次伤害";
      rateLabel = "单束 DPS";
      fields.push(["单束基础伤害", base], ["光束上限", at(model.beams)], ["预热时间", seconds(model.charge)],
        ["单束间隔", spacing === null ? "—" : seconds(spacing)], ["首次出伤", "—"]);
      extra.push(["单束基础伤害", base], ["预热时间", seconds(model.charge)]);
      if (activeTime) {
        fields.push(["技能持续时间", seconds(activeTime)], ["实际照射时长", "—"]);
        extra.push(["技能持续时间", seconds(activeTime)]);
      }
      if (spacing !== null && validMeasurement(input.multiplier)) {
        cycle(base, spacing, String(base));
      } else {
        fields.push([rateLabel, "—"]);
        formula = "伤害随照射时间递增，填入实测出伤间隔与倍率即可估算单束 DPS。";
      }
      break;
    }
    case "network": {
      const base = at(model.damage);
      const explosion = (ratio: number) => base * bonusFactor * ratio;
      fields.push(["单次射线", formatStat(hit(base))], ["攻击时长", seconds(activeTime!)],
        ["小球爆炸", formatStat(explosion(model.pair))], ["大球爆炸", formatStat(explosion(model.quad))],
        ["爆炸冷却", seconds(model.cooldown)]);
      cycle(base, elapsed(model.interval), String(base));
      unit = "单台射线伤害";
      rateLabel = "单台射线 DPS";
      const group = input.group;
      if (group === 2 || group === 4) {
        const burst = explosion(group === 2 ? model.pair : model.quad) / model.cooldown;
        extra.push(["整组爆炸 / 秒", formatStat(burst)],
          [`${group} 台全中 / 秒`, formatStat(dps! * group + burst)]);
      }
      if (duration > 0) extra.push(["攻击时长", seconds(activeTime!)]);
      break;
    }
    case "copy": {
      const ratio = at(model.multiplier);
      const reload = input.reload === 0 || validMeasurement(input.reload) ? input.reload : model.reload;
      fields.push(["武器倍率", percent(ratio)], ["换弹冷却", seconds(model.reload)]);
      formula = "智能枪塔会复制主武器攻击，填入主武器面板即可估算整匣平均 DPS。";
      const { shot, rpm, magazine } = input;
      if (validMeasurement(shot) && validMeasurement(rpm) && validMeasurement(magazine) && Number.isInteger(magazine)) {
        period = magazine * 60 / rpm + reload;
        damage = hit(shot * ratio * magazine);
        dps = damage / period;
        unit = "整匣伤害";
        formula = `${shot} × ${ratio} × ${magazine}${scale} ÷ (${magazine} × 60 ÷ ${rpm} + ${reload})`;
        extra.push(["单发伤害", formatStat(hit(shot * ratio))]);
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
      fields.push(["单次维修", formatStat(healing)]);
      if (validMeasurement(input.interval)) extra.push(["每秒维修", formatStat(healing / input.interval)]);
      formula = `${at(model.rate)} × ${formatStat(1 + bonus)} = ${formatStat(healing)} 耐久 / 次`;
      break;
    }
    case "slow": {
      const reduction = percent(at(model.slow));
      fields.push(["减速效果", reduction], ["触发间隔", seconds(model.check)], ["减速持续", seconds(model.slowDuration)]);
      formula = `每 ${seconds(model.check)} 触发一次，使敌人减速 ${reduction}，单次持续 ${seconds(model.slowDuration)}。`;
      break;
    }
  }

  if (period !== null && model.kind !== "ray") {
    fields.push([model.kind === "copy" ? "整匣周期" : model.kind === "missiles" ? "导弹冷却" : "攻击间隔", seconds(period)]);
  }
  if (dps !== null) fields.push([rateLabel, formatStat(dps)]);
  if (at(profile.power) > 0) fields.push(["基础攻击力", at(profile.power)]);
  fields.push(["耐久度", formatStat(health)], ["本级花费", cost.current], ["累计金币", cost.total]);
  const summary: TrapStat = dps !== null ? [rateLabel, formatStat(dps)]
    : model.kind === "ray" ? [rateLabel, "—"]
    : model.kind === "slow" ? ["减速效果", percent(at(model.slow))]
    : model.kind === "repair" ? ["单次维修", formatStat(healing!)]
    : model.kind === "copy" ? ["武器倍率", percent(at(model.multiplier))]
    : [unit, damage === null ? "—" : formatStat(damage)];
  return { applied, cost, attack, health, duration, extended, layerLimit, fields, extra, damage, dps, period,
    healing, formula, unit, summary, warning, timing, defaultHits, maxHits, defaultTicks, maxTicks, defaultInterval };
}

export type TrapResult = NonNullable<ReturnType<typeof simulateTrap>>;
