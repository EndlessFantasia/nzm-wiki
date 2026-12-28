import weaponSkinsJson from "@/data/weapon-skins.json";
import type { Rarity } from "@/types";

export interface WeaponSkinTag {
  name: string;
  detail: string;
}

export interface WeaponSkin {
  itemId: string;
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
