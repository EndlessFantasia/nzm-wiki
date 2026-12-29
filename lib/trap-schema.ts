import { z } from "zod";

const positive = z.number().positive();
const count = z.number().int().positive();
const ratio = positive.max(1);
const four = z.tuple([positive, positive, positive, positive]);
const reduction = ratio.lt(1);
const slows = z.tuple([reduction, reduction, reduction, reduction]);
const value = z.union([positive, four]);
const time = positive.nullable();
const cycle = z.union([positive, z.tuple([time, time, time, time])]);

// A missing cycle is deliberately different from a zero duration. Damage is per
// hit. Multi-hit totals, burn sums and rates are derived, never authored twice.
const model = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("shot"), damage: value, interval: cycle, hits: count.optional(),
    duration: value.optional(), cooldown: value.optional(), charge: positive.optional(),
    slow: slows.optional(), knockback: four.optional(), heavy: four.optional(),
  }),
  z.strictObject({ kind: z.literal("repair"), rate: four }),
  z.strictObject({ kind: z.literal("slow"), slow: slows, duration: positive }),
  z.strictObject({ kind: z.literal("decoy"), damage: four }),
  z.strictObject({ kind: z.literal("magnetic"), damage: positive, interval: positive, heal: ratio, tick: positive }),
  z.strictObject({ kind: z.literal("copy"), multiplier: four, reload: positive }),
  z.strictObject({ kind: z.literal("mine"), damage: four, interval: positive, slots: count, refill: positive }),
  z.strictObject({ kind: z.literal("missiles"), damage: four, interval: positive, missile: four, count, charge: positive }),
  z.strictObject({ kind: z.literal("poison"), damage: four, tick: four, ticks: count, interval: positive }),
  z.strictObject({
    kind: z.literal("burn"), damage: four, hits: count, tick: four, ticks: count,
    duration: positive, cooldown: positive,
  }),
  z.strictObject({
    kind: z.literal("chain"), damage: four, cooldown: positive, interval: positive,
    factor: ratio, perLink: ratio, links: count,
  }),
  z.strictObject({
    kind: z.literal("scan"), damage: positive, beams: count, hits: count, cooldown: four, duration: positive,
  }),
  z.strictObject({
    kind: z.literal("network"), damage: four, interval: positive, pair: positive, quad: positive, cooldown: positive,
  }),
]);

const profile = z.strictObject({
  tower: count,
  role: z.enum(["输出", "控制", "对空", "阻挡", "维修"]),
  basis: z.enum(["持续命中", "整轮折算", "条件触发", "攻击期间", "单次事件", "辅助"]),
  source: z.string().min(1),
  note: z.string().min(1),
  hp: value.optional(),
  hpSource: z.literal("配置").optional(),
  limit: count.optional(),
  model,
}).refine(p => p.hp !== undefined || (!p.hpSource && p.model.kind !== "magnetic"), "缺少最大耐久");

export const trapSchema = z.object({
  slug: z.string().min(1),
  title: z.string().min(1),
  tag: z.string().optional(),
  nickname: z.string().optional(),
  keywords: z.array(z.string()).optional(),
  position: z.enum(["地面", "墙壁", "天花板"]),
  range: positive.optional(),
  area: z.enum(["1x1", "2x2", "3x3"]),
  price: count,
  description: z.string().min(1),
  profile: profile.optional(),
}).refine(t => t.profile || t.tag?.includes("前瞻"), "正式陷阱缺少等级与机制数据");

export type TrapData = z.infer<typeof trapSchema>;
export type TrapProfile = z.infer<typeof profile>;
