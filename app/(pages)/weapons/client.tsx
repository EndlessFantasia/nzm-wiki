"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import type { Rarity } from "@/types";
import { useSelection } from "@/hooks/useSelection";
import { useWeaponFilters } from "@/hooks/useWeaponFilters";
import { classifyWeapon, matchesWeapon } from "@/lib/weapon-catalog";
import { FilterSection } from "@/components/Filter";
import { WeaponCard } from "@/components/WeaponCard";
import { WeaponMasonry } from "@/components/WeaponMasonry";
import { restoreCatalogNavigation } from "@/lib/catalog-navigation";
import {
  getResolvedFieldValue,
  type WeaponCatalogEntry,
} from "@/lib/weapon-consumers";
import {
  WEAPON_TYPES,
  ELEMENT_TYPES,
  RARITY_OPTIONS,
  WEAPON_SLOTS,
  type WeaponSlot,
} from "@/constants/weapons";

const DETAIL_COLUMN_QUERIES = [
  { query: "(min-width: 1280px)", columns: 3 },
  { query: "(min-width: 768px)", columns: 2 },
] as const;

const DEFAULT_WEAPON_SLOTS: WeaponSlot[] = ["主武器"];
const DEFAULT_RARITIES: Rarity[] = ["传说"];

function subscribeDetailColumns(onStoreChange: () => void) {
  const mediaQueries = DETAIL_COLUMN_QUERIES.map(({ query }) =>
    window.matchMedia(query),
  );

  mediaQueries.forEach((mediaQuery) =>
    mediaQuery.addEventListener("change", onStoreChange),
  );

  return () => {
    mediaQueries.forEach((mediaQuery) =>
      mediaQuery.removeEventListener("change", onStoreChange),
    );
  };
}

function getDetailColumnCount() {
  return (
    DETAIL_COLUMN_QUERIES.find(({ query }) => window.matchMedia(query).matches)
      ?.columns ?? 1
  );
}

function getServerDetailColumnCount() {
  return 1;
}

export default function WeaponsClient({
  weapons,
  tdWeapons,
}: {
  weapons: WeaponCatalogEntry[];
  tdWeapons: WeaponCatalogEntry[];
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const mode = searchParams.get("mode");
  const isTD = mode === "td";

  useEffect(() => {
    restoreCatalogNavigation();
  }, []);

  const [showDetails, setShowDetails] = useState(true);
  const detailColumnCount = useSyncExternalStore(
    subscribeDetailColumns,
    getDetailColumnCount,
    getServerDetailColumnCount,
  );
  const rarityState = useSelection<Rarity>("rarity", DEFAULT_RARITIES);
  const currentWeapons = isTD ? tdWeapons : weapons;
  const classifications = useMemo(() => currentWeapons.map(classifyWeapon), [currentWeapons]);
  const filters = useWeaponFilters(classifications, DEFAULT_WEAPON_SLOTS);
  const hasFilter = filters.count > 0 || rarityState.selected.size > 0;

  const resetFilters = () => {
    filters.clear();
    rarityState.clear();
  };

  const toggleMode = () => {
    const params = new URLSearchParams(searchParams.toString());
    if (isTD) {
      params.delete("mode");
    } else {
      params.set("mode", "td");
    }
    router.push(`?${params.toString()}`, { scroll: false });
  };

  const { slots, weaponTypes, elements } = filters;
  const filteredWeapons = useMemo(() => currentWeapons.filter((weapon, index) => {
    const rarity = getResolvedFieldValue(weapon.rarity);
    return matchesWeapon(classifications[index], { slots, weaponTypes, elements })
      && (!rarityState.selected.size || (rarity && rarityState.selected.has(rarity)));
  }), [currentWeapons, classifications, slots, weaponTypes, elements, rarityState.selected]);

  return (
    <>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-3xl font-bold text-foreground-strong">
            {isTD ? "塔防武器图鉴" : "武器图鉴"}
          </h1>
          <Link href="/weapons/skins" className="shrink-0 text-sm text-accent-prose hover:underline focus-visible:underline focus-visible:outline-none">涂装图鉴 →</Link>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <button
            onClick={toggleMode}
            className="min-h-11 flex-1 rounded-control border border-line-strong bg-surface-3 px-3 py-2 text-sm text-foreground-secondary transition-colors hover:bg-surface-active sm:flex-none"
          >
            {isTD ? "猎场模式" : "塔防模式"}
          </button>
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="min-h-11 flex-1 rounded-control border border-line-strong bg-surface-3 px-3 py-2 text-sm text-foreground-secondary transition-colors hover:bg-surface-active sm:flex-none"
          >
            {showDetails ? "简洁模式" : "详细模式"}
          </button>
        </div>
      </div>

      {/* 筛选区域 */}
      <div className="mb-8 rounded-panel border border-line bg-surface-2 p-4">
        <FilterSection
          title="稀有度"
          items={RARITY_OPTIONS.map((item) => ({
            ...item,
            colorOnlyWhenChecked: true,
          }))}
          selected={rarityState.selected}
          onToggle={rarityState.toggle}
          gridClass="grid grid-cols-3 gap-2 max-w-md"
          centerClass="justify-center"
        />

        <FilterSection
          title="武器槽位"
          items={WEAPON_SLOTS}
          selected={slots}
          onToggle={filters.toggleSlot}
          gridClass="grid grid-cols-3 gap-2 max-w-2xl"
          iconOnlyOnMobile
        />

        <FilterSection
          title="武器类型"
          items={WEAPON_TYPES}
          selected={weaponTypes}
          onToggle={filters.toggleType}
          gridClass="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]"
          centerClass="sm:justify-center"
        />

        <FilterSection
          title="元素类型"
          items={ELEMENT_TYPES}
          selected={elements}
          onToggle={filters.toggleElement}
          gridClass="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5"
        />

        {hasFilter && (
          <button
            onClick={resetFilters}
            className="mt-2 text-sm text-foreground-subtle hover:text-foreground-secondary transition-colors"
          >
            重置筛选
          </button>
        )}
      </div>

      {/* 结果统计 */}
      <p className="mb-4 text-sm text-foreground-subtle">
        共 {filteredWeapons.length} 件武器
      </p>

      {/* 武器列表 */}
      {showDetails ? (
        <WeaponMasonry
          weapons={filteredWeapons}
          columnCount={detailColumnCount}
        />
      ) : (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {filteredWeapons.map((weapon) => (
            <WeaponCard key={weapon.slug} weapon={weapon} />
          ))}
        </div>
      )}

      {filteredWeapons.length === 0 && (
        <div className="py-16 text-center text-foreground-subtle">
          没有符合条件的武器
        </div>
      )}
    </>
  );
}
