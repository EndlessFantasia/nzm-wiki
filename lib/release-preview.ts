import { z } from "zod";
import rawBalance from "@/data/release-preview/balance.json";
import riftFocus from "@/data/season-talents/s4/rift-focus.json";
import passives from "@/data/season-talents/s4/passives.json";
import { currentReleasePage } from "@/lib/content-preview";
import perkIds from "@/data/release-preview/perks.json";
import { getAllPerks } from "@/lib/perks";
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
  return {
    ...currentReleasePage, balance,
    perks: (["new", "changed"] as const).flatMap(change => perkIds[change].map(itemId => {
      const perk = perks.get(itemId);
      if (!perk) throw new Error(`Missing S4.5 perk ${itemId}`);
      return { perk, change };
    })),
    weapons: [
      { slug: "四维势", access: "解锁灵笼特别篇通行证获得" },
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
