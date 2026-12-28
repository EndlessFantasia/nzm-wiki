import { RARITY_ORDER } from "@/constants/common";
import { WEAPON_TYPES, type WeaponSlot } from "@/constants/weapons";
import type { ElementType, WeaponType } from "@/types";
import { getResolvedFieldValue, type WeaponCatalogEntry } from "./weapon-consumers";

export type CatalogSlot = WeaponSlot | "装置枪";
export interface WeaponClassification {
  slot?: CatalogSlot;
  weaponType?: WeaponType;
  element?: ElementType;
}

export function classifyWeapon(weapon: Pick<WeaponCatalogEntry, "useType" | "weaponType" | "element">): WeaponClassification {
  const slot = weapon.useType;
  return {
    slot: slot === "主武器" || slot === "副武器" || slot === "近战武器" ? slot : undefined,
    weaponType: getResolvedFieldValue(weapon.weaponType),
    element: getResolvedFieldValue(weapon.element),
  };
}

const typeOrder = new Map(WEAPON_TYPES.map(({ type }, index) => [type, index]));
const rarityOrder = new Map<string, number>(Object.entries(RARITY_ORDER));
type CatalogOrder = { rarity?: string; weaponType?: WeaponType; title: string };

function typeRank({ weaponType }: CatalogOrder) {
  return (weaponType && typeOrder.get(weaponType)) ?? typeOrder.size;
}

export function compareWeaponOrder(left: CatalogOrder, right: CatalogOrder) {
  return (rarityOrder.get(right.rarity ?? "") ?? 0) - (rarityOrder.get(left.rarity ?? "") ?? 0)
    || typeRank(left) - typeRank(right)
    || left.title.localeCompare(right.title, "zh-CN");
}

export interface WeaponFilters {
  slots: ReadonlySet<CatalogSlot>;
  weaponTypes: ReadonlySet<WeaponType>;
  elements: ReadonlySet<ElementType>;
}

export function matchesWeapon(item: WeaponClassification, { slots, weaponTypes, elements }: WeaponFilters) {
  return (!slots.size || (!!item.slot && slots.has(item.slot)))
    && (!weaponTypes.size || (!!item.weaponType && weaponTypes.has(item.weaponType)))
    && (!elements.size || (!!item.element && elements.has(item.element)));
}

// 只有枪种对应唯一槽位且与当前选择冲突时才切换，跨槽位枪种保留用户选择。
export function requiredSlot(items: readonly WeaponClassification[], type: WeaponType, selected: ReadonlySet<CatalogSlot>) {
  if (!selected.size) return;
  let slot: CatalogSlot | undefined;
  for (const item of items) {
    if (item.weaponType !== type || !item.slot) continue;
    if (selected.has(item.slot) || (slot && slot !== item.slot)) return;
    slot = item.slot;
  }
  return slot;
}
