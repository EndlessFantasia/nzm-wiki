"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, Search } from "lucide-react";
import { FadeInImage } from "@/components/FadeInImage";
import { FilterSection } from "@/components/Filter";
import { CollectionDetail } from "@/components/CollectionDetail";
import { DropLocations } from "@/components/DropLocations";
import { RARITY_CARD_STYLES, TRAP_POSITIONS } from "@/constants/common";
import { ELEMENT_TYPES, WEAPON_SLOTS, WEAPON_TYPES } from "@/constants/weapons";
import type { TrapType } from "@/types";
import { useSelection, useSessionValue } from "@/hooks/useSelection";
import { useWeaponFilters } from "@/hooks/useWeaponFilters";
import { restoreCatalogNavigation } from "@/lib/catalog-navigation";
import {
  catalogs, collectionQualities, filterCollection, filterDropGroups, groupAppearances, groupDrops, itemGroup, orderBySeries,
  type CatalogFilters, type CatalogKind, type CollectionItem,
} from "@/lib/collection-catalog";
import { getAssetPath } from "@/lib/path";

const focus = "focus-visible:underline focus-visible:underline-offset-4 focus-visible:outline-none";
const qualityStyles: Record<string, typeof RARITY_CARD_STYLES[string]> = {
  传说: RARITY_CARD_STYLES.legendary,
  史诗: RARITY_CARD_STYLES.epic,
  稀有: RARITY_CARD_STYLES.rare,
  超凡: { border: "border-rarity-extraordinary/60", bg: "bg-rarity-extraordinary/10", text: "text-rarity-extraordinary" },
  至臻: { border: "border-rarity-ultimate/60", bg: "bg-rarity-ultimate/10", text: "text-rarity-ultimate" },
};
const levels = ["预备", "普通", "困难", "英雄", "炼狱", "折磨", "超限", "挑战", "自由挑战"];
const skinSections = [
  { kind: "skins", label: "武器" },
  { kind: "trapSkins", label: "陷阱" },
] as const;
const skinSlots = [...WEAPON_SLOTS.map(({ type }) => ({ type })), { type: "装置枪" as const }];

function unique(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-CN", { numeric: true }));
}

type SelectOption = string | { value: string; label: string };

function FilterSelect({ label, values, value, change }: {
  label: string; values: SelectOption[]; value: string; change: (value: string) => void;
}) {
  const options = values.map(item => typeof item === "string" ? { value: item, label: item } : item);
  const currentLabel = options.find(item => item.value === value)?.label;
  return (
    <select aria-label={label} value={value} title={currentLabel || `全部${label}`} onChange={event => change(event.target.value)}
      className={`min-h-11 w-full min-w-0 truncate rounded-control border px-2 text-sm ${focus} ${value
        ? "border-line-active bg-surface-active text-foreground-strong"
        : "border-line bg-surface-3 text-foreground-secondary hover:border-line-strong"}`}>
      <option value="">全部{label}</option>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  );
}

function openItem(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.set("item", id);
  window.history.pushState({ collectionDialog: true }, "", url);
}

function AppearanceCard({ item, formCount }: { item: CollectionItem; formCount: number }) {
  const style = qualityStyles[item.rarity] ?? RARITY_CARD_STYLES.common;
  const frame = item.character ? "aspect-[4/5] overflow-hidden" : item.trap ? "mx-2 h-28 sm:h-36" : "mx-2 aspect-[8/3]";
  const picture = (
    <span className={`relative block ${frame}`}>
      <FadeInImage src={getAssetPath(item.image)} alt="" fill sizes="(min-width: 1024px) 280px, 45vw"
        className={item.character ? "object-cover object-top" : "object-contain"} />
    </span>
  );
  const title = <span className="block text-balance text-sm font-semibold leading-5 text-foreground-strong sm:text-base">{formCount > 1 ? item.character : item.name}</span>;
  return (
    <button type="button" aria-haspopup="dialog" onClick={() => openItem(item.id)}
      className={`catalog-card min-w-0 touch-manipulation ${focus}`}>
      <span className={`catalog-card-frame flex h-full flex-col overflow-hidden rounded-card border-2 ${style.border} ${style.bg}`}>
        {item.character ? (
          <>
            {picture}
            <span className="flex grow flex-col justify-center gap-1 border-t border-line-subtle px-2 py-2.5">
              {title}
              <span className={`text-xs ${style.text}`}>{[item.rarity, ...(formCount > 1 ? ["双形态"] : []), ...(item.tags ?? [])].join(" · ")}</span>
            </span>
          </>
        ) : (
          <>
            <span className="p-2 text-left sm:p-3">{title}</span>
            {picture}
            <span className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 p-2 text-left text-xs leading-5 sm:p-3">
              <span className="text-pretty text-foreground-secondary">{item.access.join(" · ")}</span>
              {!!item.tags?.length && <span className={style.text}>{item.tags.join(" · ")}</span>}
            </span>
          </>
        )}
      </span>
    </button>
  );
}

function DropRow({ items }: { items: CollectionItem[] }) {
  const first = items[0];
  const { rarity, category, sources } = first;
  const type = <><span className={qualityStyles[rarity]?.text}>{rarity}</span> · {category}</>;
  if (items.length === 1) {
    return (
      <button type="button" aria-haspopup="dialog" onClick={() => openItem(first.id)}
        className="group grid w-full min-w-0 items-center gap-y-2 py-3 text-left text-sm hover:bg-surface-2 focus-visible:outline-none md:grid-cols-[34%_66%] md:px-3">
        <span className="flex min-w-0 items-center gap-3 pr-2">
          <FadeInImage src={getAssetPath(first.image)} width={92} height={64} alt="" className="h-14 w-20 shrink-0 object-contain md:w-24" />
          <span className="min-w-0">
            <span className="block font-semibold text-foreground-strong group-focus-visible:underline group-focus-visible:underline-offset-4">{first.name}</span>
            <span className="mt-1 block text-xs text-foreground-muted">{type}</span>
          </span>
        </span>
        <span className="min-w-0 text-foreground-secondary">
          <DropLocations sources={sources ?? []} />
        </span>
      </button>
    );
  }
  return (
    <div role="group" aria-label={`${rarity}${category}，共 ${items.length} 件，掉落地点相同`} className="py-3 text-sm md:px-3">
      <div className="grid gap-y-2 text-foreground-secondary md:grid-cols-[34%_66%]">
        <p className="font-semibold">
          {type}
          <span className="ml-2 text-xs font-normal text-foreground-muted">{items.length} 件</span>
        </p>
        <DropLocations sources={sources ?? []} expandable />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-2 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]">
        {items.map(item => (
          <button type="button" key={item.id} aria-haspopup="dialog" onClick={() => openItem(item.id)}
            className={`flex min-h-12 items-center gap-2 rounded-control px-1 text-left text-xs font-semibold text-foreground-strong hover:bg-surface-3 sm:text-sm ${focus}`}>
            <FadeInImage src={getAssetPath(item.image)} width={72} height={48} alt=""
              className={`h-11 shrink-0 object-contain ${category === "武器" ? "w-14 sm:w-16" : "w-12"}`} />
            <span className="min-w-0 text-balance wrap-anywhere">{item.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function DropList({ groups }: { groups: CollectionItem[][] }) {
  return (
    <div className="divide-y divide-line-subtle border-y border-line">
      <div className="hidden grid-cols-[34%_24%_21%_21%] bg-surface-2 px-3 py-2.5 text-sm font-medium text-foreground-muted md:grid">
        <span>掉落物</span><span>地图</span><span>掉落首领</span><span>难度</span>
      </div>
      {groups.map(items => <DropRow key={items[0].id} items={items} />)}
    </div>
  );
}

export function CollectionCatalog({ kind, items }: { kind: CatalogKind; items: CollectionItem[] }) {
  useEffect(() => { restoreCatalogNavigation(); }, []);
  const [query, setQuery] = useSessionValue("query");
  const [group, setGroup] = useSessionValue("group");
  const [access, setAccess] = useSessionValue("access");
  const [series, setSeries] = useSessionValue("skin-series");
  const [skinOrder, setSkinOrder] = useSessionValue("skin-order", "equipment");
  const [map, setMap] = useSessionValue("map");
  const [difficulty, setDifficulty] = useSessionValue("difficulty");
  const [boss, setBoss] = useSessionValue("boss");
  const [entrance, setEntrance] = useSessionValue("entrance");
  const [expanded, setExpanded] = useState(false);
  const rarities = useSelection<string>("rarity");
  const tags = useSelection<string>("series");
  const categories = useSelection<string>("category");
  const weaponFilters = useWeaponFilters(items);
  const positions = useSelection<TrapType>("position");
  const catalog = catalogs[kind];
  const isDrops = kind === "drops";
  const isSkin = kind === "skins" || kind === "trapSkins";
  const options = useMemo(() => ({
    groups: unique(items.map(itemGroup)),
    series: unique(items.map(item => item.series ?? "")),
    tags: unique(items.flatMap(item => item.tags ?? [])),
    access: unique(items.flatMap(item => item.access)),
    rarities: collectionQualities.filter(value => items.some(item => item.rarity === value)),
    maps: unique(items.flatMap(item => item.sources?.map(row => row.map) ?? [])),
  }), [items]);
  const sourceOptions = useMemo(() => items.flatMap(item =>
    (item.sources ?? []).filter(row => !map || row.map === map)), [items, map]);
  const filters = {
    query, group, access, series, map, boss, difficulty, entrance,
    rarities: rarities.selected, tags: tags.selected, categories: categories.selected,
    slots: weaponFilters.slots, weaponTypes: weaponFilters.weaponTypes, elements: weaponFilters.elements,
    positions: positions.selected,
  };
  const extraCount = rarities.selected.size + tags.selected.size + categories.selected.size + Number(!!series)
    + weaponFilters.count + positions.selected.size;
  const active = query || group || access || map || boss || difficulty || entrance || extraCount;
  const dropGroups = useMemo(() => isDrops ? groupDrops(items) : null, [isDrops, items]);
  const orderedItems = useMemo(() => {
    if (isSkin && skinOrder === "series") return orderBySeries(items);
    return dropGroups?.flat() ?? items;
  }, [dropGroups, isSkin, items, skinOrder]);
  const visibleGroups = active && dropGroups ? filterDropGroups(dropGroups, filters) : dropGroups;
  // 下拉框只受其他条件影响，选中一把武器后仍能直接换到同类武器。
  const candidates = !active ? orderedItems : visibleGroups?.flat()
    ?? filterCollection(orderedItems, isSkin ? { ...filters, group: "" } : filters);
  const groups = isSkin && active ? unique([group, ...candidates.map(itemGroup)]) : options.groups;
  const results = isSkin && group ? candidates.filter(item => itemGroup(item) === group) : candidates;
  const appearances = kind === "characters" ? groupAppearances(orderedItems, results) : groupAppearances(results);

  function reset(next: Partial<CatalogFilters> = {}) {
    setQuery("");
    setGroup(next.group ?? "");
    setMap(next.map ?? "");
    setAccess("");
    setSeries("");
    setDifficulty("");
    setBoss("");
    setEntrance("");
    rarities.clear();
    tags.clear();
    categories.clear();
    if (kind === "skins") weaponFilters.clear();
    if (kind === "trapSkins") positions.clear();
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2 sm:mb-6 sm:gap-5">
        <h1 className="text-2xl font-bold text-foreground-strong sm:text-3xl">{isSkin ? "涂装图鉴" : catalog.title}</h1>
        {isSkin && (
          <nav aria-label="涂装分类" className="flex gap-1.5 text-sm sm:gap-2">
            {skinSections.map(section => (
              <Link key={section.kind} href={catalogs[section.kind].route} aria-label={catalogs[section.kind].category}
                aria-current={section.kind === kind ? "page" : undefined}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border px-1.5 sm:px-4 ${focus} ${section.kind === kind
                  ? "border-line-active bg-surface-active font-medium text-foreground-strong"
                  : "border-line bg-surface-3 text-foreground-secondary hover:border-line-strong"}`}>
                {section.label}<span className="hidden sm:inline">涂装</span>
              </Link>
            ))}
          </nav>
        )}
        <button type="button" aria-expanded={expanded} aria-controls="collection-filters"
          className={`ml-auto flex min-h-11 shrink-0 items-center gap-1 text-sm md:hidden ${focus} ${extraCount ? "text-accent" : "text-foreground-secondary"}`}
          onClick={() => setExpanded(!expanded)}>
          筛选{extraCount > 0 && ` (${extraCount})`}<ChevronDown size={16} className={expanded ? "rotate-180" : ""} />
        </button>
      </div>
      <section aria-label="筛选" className="@container rounded-panel border border-line bg-surface-2 p-3 sm:p-4">
        <div className={`grid grid-cols-2 gap-2 ${isDrops ? "@min-[32rem]:grid-cols-4 @min-[45rem]:grid-cols-6" : "md:grid-cols-4"}`}>
          <label className={`flex min-h-11 min-w-0 items-center gap-2 rounded-control border border-line bg-surface-inset px-3 has-[:focus-visible]:border-line-active ${isDrops ? "col-span-full @min-[45rem]:col-span-2" : "col-span-2"}`}>
            <Search size={17} aria-hidden className="shrink-0 text-foreground-muted" />
            <input type="search" aria-label={`搜索${catalog.title}`} placeholder={catalog.hint}
              className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-foreground-subtle max-[360px]:placeholder:text-sm"
              value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          {isDrops ? (
            <>
              <FilterSelect label="地图" values={options.maps} value={map}
                change={value => { setMap(value); setBoss(""); setDifficulty(""); }} />
              <FilterSelect label="难度" values={levels.filter(level => sourceOptions.some(row => row.difficulty === level))}
                value={difficulty} change={setDifficulty} />
              <FilterSelect label="首领" values={unique(sourceOptions.map(row => row.boss))} value={boss} change={setBoss} />
              <FilterSelect label="来源" values={[
                { value: "常规入口", label: "当前可刷" },
                { value: "历史入口", label: "往期历史" },
              ]} value={entrance} change={setEntrance} />
            </>
          ) : (
            <>
              <FilterSelect label={kind === "skins" ? "武器" : kind === "trapSkins" ? "陷阱" : "角色"} values={groups} value={group} change={setGroup} />
              <FilterSelect label="获取途径" values={options.access} value={access} change={setAccess} />
            </>
          )}
        </div>
        <div id="collection-filters"
          className={`${expanded ? "grid" : "hidden"} min-w-0 gap-x-6 text-sm md:grid [&_fieldset]:mb-0 ${kind === "skins"
            ? "mt-3 gap-y-3 [&_label]:px-1 [&_legend]:mb-2 [&_legend]:text-base @min-[32rem]:[&_legend]:float-left @min-[32rem]:[&_legend]:mb-0 @min-[32rem]:[&_legend]:w-20 @min-[32rem]:[&_legend]:leading-[2.75rem]"
            : kind === "trapSkins"
              ? "mt-5 gap-y-4 @min-[35rem]:grid-cols-2 @min-[56rem]:grid-cols-[2fr_3fr_2fr_4fr] [&_label]:px-1"
              : "mt-5 gap-y-4 @min-[48rem]:grid-cols-[1fr_2fr] max-sm:[&_label]:px-1"}`}>
          <div className={kind === "skins" ? "grid gap-x-6 gap-y-3 @min-[40rem]:grid-cols-[2fr_3fr]" : "contents"}>
            <FilterSection title="稀有度" items={options.rarities.map(type => ({
              type, color: rarities.selected.has(type) ? qualityStyles[type]?.text : undefined,
            }))} selected={rarities.selected} onToggle={rarities.toggle} centerClass="justify-center"
              gridClass="grid grid-flow-col auto-cols-fr gap-2 [&_label]:px-1" />
            {kind === "skins" && (
              <FilterSection title="武器槽位" items={skinSlots} selected={weaponFilters.slots}
                onToggle={weaponFilters.toggleSlot} centerClass="justify-center"
                gridClass="grid grid-cols-2 gap-2 @min-[19rem]:grid-cols-4" />
            )}
          </div>
          {kind === "skins" && (
            <>
              <FilterSection title="武器类型" items={WEAPON_TYPES} selected={weaponFilters.weaponTypes}
                onToggle={weaponFilters.toggleType} centerClass="justify-center"
                gridClass="grid grid-cols-3 gap-2 @min-[23rem]:grid-cols-4 @min-[34rem]:grid-cols-5 @min-[58rem]:grid-cols-7 @max-[47rem]:[&_canvas]:hidden @max-[73rem]:[&_canvas]:h-auto! @max-[73rem]:[&_canvas]:w-7!" />
              <FilterSection title="元素类型" items={ELEMENT_TYPES} selected={weaponFilters.elements}
                onToggle={weaponFilters.toggleElement} centerClass="justify-center"
                gridClass="grid grid-cols-3 gap-2 @min-[25rem]:grid-cols-5" />
            </>
          )}
          {kind === "trapSkins" && (
            <FilterSection title="位置类型" items={TRAP_POSITIONS.map(type => ({ type }))} selected={positions.selected}
              onToggle={positions.toggle} centerClass="justify-center" gridClass="grid grid-cols-3 gap-2" />
          )}
          {options.series.length > 0 && (
            <fieldset className="min-w-0">
              <legend className="mb-3 text-lg font-semibold text-foreground-secondary">系列</legend>
              <FilterSelect label="系列" values={options.series} value={series} change={setSeries} />
            </fieldset>
          )}
          {isDrops ? (
            <FilterSection title="物品类型" items={options.groups.map(type => ({ type }))}
              selected={categories.selected} onToggle={categories.toggle}
              gridClass="grid grid-cols-2 gap-2 min-[340px]:grid-cols-3 sm:grid-cols-5" centerClass="justify-center" />
          ) : options.tags.length > 0 && (
            <FilterSection title={kind === "trapSkins" ? "联动" : "系列"} items={options.tags.map(type => ({ type }))}
              selected={tags.selected} onToggle={tags.toggle}
              gridClass={kind === "trapSkins" ? "grid grid-cols-2 gap-2 @min-[38rem]:grid-cols-3"
                : kind === "skins" ? "flex flex-wrap gap-2 [&_label]:grow [&_label]:px-2"
                  : "grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(7rem,1fr))]"}
              centerClass="justify-center" />
          )}
        </div>
      </section>
      <div className={`my-1 flex min-h-11 flex-wrap items-center justify-between gap-x-2 text-sm text-foreground-subtle sm:my-2 ${isSkin ? "max-[400px]:gap-x-1 max-[400px]:text-xs" : ""}`}>
        <p role="status">
          共 {kind === "characters" && `${new Set(results.map(itemGroup)).size} 名角色，`}
          {kind === "skins" && `${new Set(results.map(itemGroup)).size} 把武器，`}
          {kind === "trapSkins" && `${new Set(results.map(itemGroup)).size} 种陷阱，`}
          {kind === "characters" ? appearances.length : results.length} {isDrops ? "件掉落物" : isSkin ? "款涂装" : "款外观"}
        </p>
        {isSkin && (
          <div role="group" aria-label="涂装排序" className="ml-auto flex items-center gap-1">
            {(["equipment", "series"] as const).map(order => (
              <button key={order} type="button" aria-pressed={skinOrder === order} onClick={() => setSkinOrder(order)}
                className={`min-h-11 min-w-11 text-foreground-muted hover:text-foreground aria-pressed:font-semibold aria-pressed:text-accent min-[400px]:px-2 ${focus}`}>
                {order === "series" ? "按系列" : kind === "skins" ? "按武器" : "按陷阱"}
              </button>
            ))}
          </div>
        )}
        {!!active && (
          <button type="button" className={`min-h-11 text-foreground-secondary hover:text-foreground ${focus}`}
            onClick={() => reset()}>重置筛选</button>
        )}
      </div>
      {!results.length ? (
        <p className="py-16 text-center text-foreground-subtle">没有符合条件的{catalog.category}</p>
      ) : visibleGroups ? (
        <DropList groups={visibleGroups} />
      ) : (
        <div className={`grid grid-cols-2 gap-3 sm:gap-5 ${kind === "characters"
          ? "sm:grid-cols-3 md:grid-cols-4 @min-[52rem]:grid-cols-5 @min-[66rem]:grid-cols-6"
          : kind === "trapSkins" ? "sm:grid-cols-3 md:grid-cols-4 @min-[60rem]:grid-cols-5" : "sm:grid-cols-3 @min-[52rem]:grid-cols-4"}`}>
          {appearances.map(({ key, cover, forms }) => <AppearanceCard key={key} item={cover} formCount={forms.length} />)}
        </div>
      )}
      <Suspense>
        <CollectionDetail items={orderedItems} results={results}
          onFilter={next => { reset(next); window.scrollTo({ top: 0 }); }} />
      </Suspense>
    </>
  );
}
