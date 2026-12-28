"use client";

import type { ElementType, WeaponType } from "@/types";
import { requiredSlot, type CatalogSlot, type WeaponClassification } from "@/lib/weapon-catalog";
import { useSelection } from "./useSelection";

export function useWeaponFilters(items: readonly WeaponClassification[], initialSlots?: CatalogSlot[]) {
  const slots = useSelection<CatalogSlot>("slot", initialSlots);
  const types = useSelection<WeaponType>("type");
  const elements = useSelection<ElementType>("element");

  function toggleType(type: WeaponType) {
    if (!types.selected.has(type)) {
      const next = requiredSlot(items, type, slots.selected);
      if (next) slots.selectOnly(next);
    }
    types.toggle(type);
  }

  function clear() {
    slots.clear();
    types.clear();
    elements.clear();
  }

  return {
    slots: slots.selected, weaponTypes: types.selected, elements: elements.selected,
    toggleSlot: slots.toggle, toggleType, toggleElement: elements.toggle, clear,
    count: slots.selected.size + types.selected.size + elements.selected.size,
  };
}
