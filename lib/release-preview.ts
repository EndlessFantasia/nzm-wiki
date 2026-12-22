import { z } from "zod";
import rawBalance from "@/data/release-preview/balance.json";
import riftFocus from "@/data/season-talents/s4/rift-focus.json";
import passives from "@/data/season-talents/s4/passives.json";
import { currentReleasePage } from "@/lib/content-preview";
import perkIds from "@/data/release-preview/perks.json";
import { getAllPerks } from "@/lib/perks";
import { NUM_MODIFIER_RESOLVER } from "@/lib/num-modifier-data";
import { getResolvedWeaponBySlugSync } from "@/lib/weapons";

const balanceSchema = z.array(z.strictObject({
  target: z.string().min(1),
  href: z.string().startsWith("/"),
  label: z.string().min(1),
  before: z.number().finite().nullable(),
  initial: z.number().finite().nullable(),
  after: z.number().finite(),
  format: z.enum(["number", "percent", "seconds"]),
  mode: z.string().min(1),
  source: z.string().min(1),
}).refine(row => row.before !== row.initial || row.initial !== row.after, "三个阶段均相同的数值不属于平衡调整"));
const balance = balanceSchema.parse(rawBalance);
export type PreviewBalance = (typeof balance)[number];

export function getReleasePreview() {
  if (!currentReleasePage) return null;
  const perks = new Map(getAllPerks().map(perk => [perk.itemId, perk]));
  const tracking = NUM_MODIFIER_RESOLVER.resolveValue({ row: "lc:121400044_1_0", field: "base" }, "percent");
  const shot = NUM_MODIFIER_RESOLVER.resolveValue({ row: "lc:1410210105_1_0", field: "coefficient" }, "percent");
  return {
    ...currentReleasePage, balance,
    hotfix: [
      { name: "光暗冷焰", href: "/perks/slot-4/光暗冷焰", detail: `追踪弹伤害加成从 70% 提高到 ${tracking.text}。` },
      { name: "光暗死神", href: "/perks/slot-4/光暗死神", detail: `每层光能量额外提高 ${shot.text} 射击伤害，最多 3 层。` },
      { name: "光暗炎帝", href: "/perks/slot-4/光暗炎帝", detail: "强化基础时长调整为 8 秒，每层暗能量再延长 0.5 秒。" },
      { name: "光暗冥河", href: "/perks/slot-4/光暗冥河", detail: "消耗 1 至 3 层蓄能，转为弱点伤害的概率分别为 33%、66%、100%。满射速开火有 5% 概率获得光能量。" },
      { name: "超限轮换", href: "/overlimit?module=map-rotation", detail: "五张地图的羁绊轮换改在 12 月 21 日、28 日和 1 月 4 日、11 日凌晨 2 点切换。" },
      { name: "纯白至上", href: "/weapons/纯白至上", detail: "新增 NZ 券商店购买途径。蓝图可通过参与玩法获取，1 天体验卡改为武器收藏奖励。" },
    ],
    perks: (["new", "changed"] as const).flatMap(change => perkIds[change].map(itemId => {
      const perk = perks.get(itemId);
      if (!perk) throw new Error(`Missing S4.5 perk ${itemId}`);
      return { perk, change };
    })),
    weapons: [
      { slug: "四维势", access: "解锁灵笼特别篇通行证获得" },
      { slug: "唐刀-阿赖耶识", access: "在商城购买获得" },
      { slug: "破晓链锯刀", access: "参与活动获得" },
      { slug: "蚀梦", access: "挑战英雄及以上难度的灯塔保卫战有概率掉落" },
      { slug: "圣诞雪镐", access: "参与活动获得" },
    ].flatMap(({ slug, access }) => {
      const weapon = getResolvedWeaponBySlugSync(slug, "lc");
      return weapon && !weapon.draft ? [{ slug, name: weapon.title, access }] : [];
    }),
    talent: { tree: riftFocus, passives: [...passives.trees["rift-focus"].light, ...passives.trees["rift-focus"].dark] },
  };
}

export function formatPreviewBalance(value: number | null, format: "number" | "percent" | "seconds") {
  if (value === null) return "—";
  const quantity = Number((format === "percent" ? value * 100 : value).toFixed(6));
  return `${quantity}${format === "percent" ? "%" : format === "seconds" ? " 秒" : ""}`;
}

export function formatPreviewDelta({ before, initial, after, format }: PreviewBalance) {
  if (before === null) return initial === null ? "正式版新增" : "原服无此项";
  if (after === before) return "恢复原服数值";
  const delta = after - before;
  const amount = format === "percent"
    ? `${formatPreviewBalance(delta * 100, "number")} 个百分点`
    : formatPreviewBalance(delta, format);
  return `较原服 ${delta > 0 ? "+" : ""}${amount}`;
}
