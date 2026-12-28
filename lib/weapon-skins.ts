import weaponSkinsJson from "@/data/weapon-skins.json";
import type { Rarity } from "@/types";
import type { WeaponClassification } from "./weapon-catalog";

export interface WeaponSkinTag {
  name: string;
  detail: string;
}

export interface WeaponSkin {
  itemId: string;
  /** 仅无武器 MDX 的组在原皮上保存筛选字段。 */
  classification?: WeaponClassification;
  visualItemId?: string;
  name: string;
  original: boolean;
  rarity: Rarity;
  special: boolean;
  tags: WeaponSkinTag[];
  access: string[];
  description: string;
  story: string;
}

const weaponSkins = (weaponSkinsJson as { weapons: Record<string, WeaponSkin[]> }).weapons;
export const standaloneSkins = weaponSkinsJson.standalone as Record<string, WeaponSkin[]>;

export function getWeaponSkins(slug: string): WeaponSkin[] {
  return weaponSkins[slug] ?? [];
}
