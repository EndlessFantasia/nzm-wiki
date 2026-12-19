import type { Metadata } from "next";
import { existsSync } from "node:fs";
import { getAllPerks } from "@/lib/perks";
import { getPerkConfiguredAvailability } from "@/lib/perk-release";
import { getAllResolvedWeapons } from "@/lib/weapons";
import { getResolvedFieldValue } from "@/lib/weapon-consumers";
import { getWeaponSkins } from "@/lib/weapon-skins";
import type { Catalog } from "@/lib/records/model";
import RecordsPanel from "@/components/records/RecordsPanel";

export const metadata: Metadata = {
  title: "战绩面板",
  description: "在浏览器本地查看逆战未来历史战绩、对局详情、地图分布、每日简报和配装计划。",
  alternates: { canonical: "/records" },
};

function icon(path: string) {
  return existsSync("public/webp/icons/" + path + ".webp") ? "/webp/icons/" + path + ".webp" : undefined;
}

export default async function RecordsPage() {
  const weapons = await getAllResolvedWeapons("lc");
  const catalog: Catalog = {
    weapons: weapons.map(w => ({
      id: String(w.raw.item?.ItemID ?? w.slug), name: w.title,
      ranged: w.useType === "主武器" || w.useType === "副武器",
      type: getResolvedFieldValue(w.weaponTypeId), icon: icon("weapons/normal/" + w.title),
      skins: getWeaponSkins(w.slug).map(s => s.itemId),
      href: "/weapons/" + encodeURIComponent(w.slug),
    })),
    plugins: getAllPerks().map(p => ({
      id: p.itemId, name: p.name, slot: p.slot, icon: p.icon ? icon("perks/" + p.icon) : undefined,
      types: p.weaponType ?? [], names: p.weaponNames ?? [],
      selectable: (Number(p.rarity) === 3 || p.rarity === "传说") && getPerkConfiguredAvailability(p) === "online",
      href: "/perks/" + p.slug,
    })),
  };
  return <RecordsPanel catalog={catalog} />;
}
