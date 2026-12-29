import { z } from "zod";
import snapshot from "../data/tower-defense/traps.json";

const name = z.string().min(1);
const positive = z.number().positive();
const nonnegative = z.number().nonnegative();
const count = z.number().int().positive();
const ratio = positive.max(1);
const four = <T extends z.ZodType>(item: T) => z.tuple([item, item, item, item]);
const values = four(positive);
const interval = z.union([positive, values]);
const animation = { animation: positive, notify: nonnegative };
const dot = { tick: values, dotDuration: positive, tickPeriod: positive };
const slow = four(ratio.lt(1));

const model = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("shot"), damage: values, interval, hits: count.optional(),
    duration: positive.optional(), cooldown: positive.optional(), charge: positive.optional(),
    spacing: positive.optional(), delay: nonnegative.optional(),
    animation: positive.optional(), notify: nonnegative.optional(),
    slow: slow.optional(), slowDuration: positive.optional(), speedModifier: z.number().optional(),
    knockback: values.optional(), heavy: values.optional(),
    stun: positive.optional(), knockDelay: positive.optional(),
  }),
  z.strictObject({ kind: z.literal("repair"), rate: values }),
  z.strictObject({ kind: z.literal("slow"), slow, slowDuration: positive, check: positive }),
  z.strictObject({ kind: z.literal("decoy"), damage: values }),
  z.strictObject({
    kind: z.literal("magnetic"), damage: values, interval: positive, heal: ratio,
    tick: positive, delay: nonnegative, animCD: positive, ...animation,
  }),
  z.strictObject({ kind: z.literal("copy"), multiplier: values, reload: positive }),
  z.strictObject({
    kind: z.literal("mine"), damage: values, interval: positive, cooldown: positive, slots: count, refill: positive,
  }),
  z.strictObject({ kind: z.literal("missiles"), damage: values, interval: positive, missile: values, count, charge: positive }),
  z.strictObject({
    kind: z.literal("poison"), damage: values, interval: positive, cooldown: positive, ...animation, ...dot,
  }),
  z.strictObject({
    kind: z.literal("burn"), damage: values, duration: positive, cooldown: positive, spacing: positive.optional(), ...dot,
  }),
  z.strictObject({
    kind: z.literal("chain"), damage: values, cooldown: positive, charge: positive,
    interval: positive, factor: ratio, jumps: count, bonuses: z.array(positive).min(1),
  }),
  z.strictObject({
    kind: z.literal("scan"), damage: values, beams: count, spacing: positive, charge: positive,
    cooldown: values, forward: positive, back: positive,
  }),
  z.strictObject({
    kind: z.literal("network"), damage: values, interval: positive, duration: positive,
    pair: positive, quad: positive, cooldown: positive,
  }),
  z.strictObject({
    kind: z.literal("ray"), damage: values, interval: positive, beams: four(count), charge: positive,
    duration: positive.optional(), curve: z.array(z.tuple([nonnegative, z.number()])).min(2),
  }),
]);

const source = z.strictObject({
  param: name, preset: name, actor: name, towerKey: name, npc: count,
  skills: z.array(name).min(1), buffs: z.array(name), modifiers: z.array(z.string().regex(/^\d+_\d+_\d+$/)),
  settlements: z.array(z.strictObject({
    row: z.string().regex(/^\d+_\d+$/), scale: z.number(), base: z.number(), td: z.boolean(),
  })),
  montage: name.optional(), curve: name.optional(),
  radius: nonnegative.optional(), levelRange: positive.optional(), blastRadius: positive.optional(),
  boxName: name.optional(), box: z.tuple([positive, positive, positive]).optional(),
  skillHalfSize: z.tuple([positive, positive, positive]).optional(),
  areaId: count.optional(), triggerInterval: positive.optional(),
  offsets: z.array(z.number()).optional(),
  levelConflict: z.strictObject({ level: count.max(4), row: count, embedded: count }).optional(),
});

export const placement = {
  position: z.enum(["地面", "墙壁", "天花板"]),
  area: z.enum(["1x1", "2x2", "3x3"]),
  price: count,
};

export const trapStats = {
  limit: z.number().int().nonnegative(), hp: values, power: four(nonnegative), model, source,
};

// The first settlement belongs to the primary hit. A DoT or missile has its
// own row. Verify all four projected amounts even in a checkout without refs.
export const trapProjection = z.strictObject({ slug: name, ...placement, ...trapStats })
  .superRefine(({ model: m, power, source: evidence }, ctx) => {
    if ("damage" in m) {
      const secondary = m.kind === "missiles" ? m.missile : m.kind === "poison" || m.kind === "burn" ? m.tick : null;
      for (const [index, vector] of [m.damage, secondary].entries()) {
        if (!vector) continue;
        const row = evidence.settlements[index];
        if (!row || vector.some((n, i) => Math.abs(n - (power[i] * row.scale + row.base)) > 1e-7)) {
          ctx.addIssue({ code: "custom", message: `${evidence.towerKey} 缺少对应的伤害结算或等级数值不一致` });
        }
      }
    }
    if (("animation" in m || "notify" in m) &&
        (m.notify == null || m.animation == null || m.notify >= m.animation || !evidence.montage)) {
      ctx.addIssue({ code: "custom", message: "攻击动画与通知不匹配" });
    }
    if (m.kind === "ray" && (!evidence.curve || m.curve.some(([x], i) => i > 0 && x <= m.curve[i - 1][0]))) {
      ctx.addIssue({ code: "custom", message: "缺少光束曲线或时间轴顺序异常" });
    }
  });

export const trapProjections = z.record(z.string().regex(/^[1-9]\d*$/), trapProjection).parse(snapshot);
