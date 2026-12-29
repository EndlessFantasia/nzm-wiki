"use client";

import Link from "next/link";
import type { Trap, TrapType } from "@/types";
import { useSelection, useSessionValue } from "@/hooks/useSelection";
import { FilterSection } from "@/components/Filter";
import { TrapCard } from "@/components/TrapCard";
import { TowerNav } from "@/components/traps/TowerNav";
import { TRAP_POSITIONS } from "@/constants/common";

export default function TrapsClient({ traps, showHeading = true }: { traps: Trap[]; showHeading?: boolean }) {
  const position = useSelection<TrapType>("type");
  const role = useSelection<string>("role");
  const [search, setSearch] = useSessionValue("name");
  const [sort, setSort] = useSessionValue("sort", "default");
  const roles = [...new Set(traps.map(t => t.profile?.role ?? t.tag).filter(t => t !== undefined))];
  const terms = search.trim().toLowerCase().split(/\s+/);
  const filtered = traps.filter(trap =>
    (!position.selected.size || position.selected.has(trap.position))
    && (!role.selected.size || role.selected.has(trap.profile?.role ?? trap.tag ?? ""))
    && terms.every(term => [trap.title, trap.nickname, trap.description, trap.position, trap.tag,
      trap.profile?.role, ...(trap.keywords ?? [])].some(s => s?.toLowerCase().includes(term))));
  if (sort === "price") filtered.sort((a, b) => a.price - b.price);
  if (sort === "area") filtered.sort((a, b) => a.area.localeCompare(b.area) || a.price - b.price);
  function clear() {
    position.clear();
    role.clear();
    setSearch("");
    setSort("default");
  }

  return (
    <>
      {showHeading && <>
        <h1 className="mb-5 text-3xl font-bold text-foreground-strong">陷阱图鉴</h1>
        <TowerNav current="traps" />
      </>}
      <div className="rounded-panel border border-line bg-surface-2 p-4">
        <div className="grid gap-x-6 gap-y-3 md:grid-cols-[minmax(0,3fr)_minmax(0,5fr)]">
          <FilterSection title="摆放位置" items={TRAP_POSITIONS.map(type => ({ type }))}
            selected={position.selected} onToggle={position.toggle} gridClass="grid grid-cols-3 gap-2" />
          <FilterSection title="主要用途" items={roles.map(type => ({ type }))}
            selected={role.selected} onToggle={role.toggle} gridClass="grid grid-cols-3 gap-2 sm:grid-cols-5" />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input type="search" value={search} aria-label="搜索陷阱" placeholder="搜索陷阱名称、别名或效果"
            onChange={e => setSearch(e.target.value)}
            className="min-h-11 min-w-0 flex-1 basis-52 rounded-control border border-line-subtle bg-surface-inset px-3 text-sm placeholder:text-foreground-muted hover:border-line focus-visible:border-line-active focus-visible:outline-none" />
          <select value={sort} aria-label="陷阱排序" onChange={e => setSort(e.target.value)}
            className="min-h-11 rounded-control border border-line bg-surface-3 px-3 text-sm focus-visible:underline focus-visible:outline-none">
            <option value="default">默认排序</option>
            <option value="price">造价从低到高</option>
            <option value="area">占地从小到大</option>
          </select>
          <button className="min-h-11 px-2 text-sm text-foreground-muted hover:text-foreground focus-visible:underline"
            type="button" onClick={clear}>重置</button>
        </div>
      </div>
      <div className="my-4 flex items-center gap-4 text-sm">
        <p aria-live="polite" className="text-foreground-muted">共 {filtered.length} 个陷阱</p>
        <Link href="/traps/skins" className="text-accent-prose hover:underline focus-visible:underline">陷阱涂装 →</Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
        {filtered.map(trap => <TrapCard key={trap.slug} trap={trap} />)}
      </div>
      {!filtered.length && <p className="py-16 text-center text-foreground-muted">没有符合条件的陷阱</p>}
    </>
  );
}
