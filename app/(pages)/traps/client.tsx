"use client";

import Link from "next/link";
import type { Trap, TrapType } from "@/types";
import { useSelection } from "@/hooks/useSelection";
import { FilterSection } from "@/components/Filter";
import { TrapCard } from "@/components/TrapCard";

const TRAP_TYPES: { type: TrapType }[] = [
  { type: "地面" },
  { type: "墙壁" },
  { type: "天花板" },
];

export default function TrapsClient({
  traps,
  showHeading = true,
}: {
  traps: Trap[];
  showHeading?: boolean;
}) {
  const typeState = useSelection<TrapType>("type");

  const hasFilter = typeState.selected.size > 0;

  const resetFilters = () => {
    typeState.clear();
  };

  const filteredTraps = traps.filter((trap) => {
    const typeMatch =
      typeState.selected.size === 0 ||
      (trap.position && typeState.selected.has(trap.position));
    return typeMatch;
  });

  return (
    <>
      {showHeading && (
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground-strong">陷阱图鉴</h1>
        </div>
      )}

      {/* 筛选区域 */}
      <div className="mb-8 rounded-panel border border-line bg-surface-2 p-4">
        <FilterSection
          title="位置类型"
          items={TRAP_TYPES}
          selected={typeState.selected}
          onToggle={typeState.toggle}
          gridClass="grid grid-cols-3 gap-2"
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
      <div className="mb-4 flex items-center gap-4 text-sm">
        <p className="text-foreground-subtle">共 {filteredTraps.length} 个陷阱</p>
        <Link href="/traps/skins" className="text-accent-prose hover:underline focus-visible:underline focus-visible:outline-none">陷阱涂装 →</Link>
      </div>

      {/* 陷阱列表 */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {filteredTraps.map((trap) => (
          <TrapCard key={trap.slug} trap={trap} />
        ))}
      </div>

      {filteredTraps.length === 0 && (
        <div className="py-16 text-center text-foreground-subtle">
          没有符合条件的陷阱
        </div>
      )}
    </>
  );
}
