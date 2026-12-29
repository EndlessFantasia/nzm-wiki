"use client";

import { useEffect, useMemo } from "react";
import { ChevronDown, RotateCcw, Search, X } from "lucide-react";
import { setFilters, useEnemyQuery } from "@/hooks/useEnemyQuery";
import type { Boss, Enemy } from "@/types";
import type { HunterMonster } from "@/lib/hunter-monster-health";
import { getLcMapImagePath } from "@/lib/lc-maps";
import { getAssetPath } from "@/lib/path";
import { restoreCatalogNavigation } from "@/lib/catalog-navigation";
import {
  ENEMY_KINDS, ENEMY_ORDER, enemyAreaHealth, enemyAreaOptions, enemyHealth, enemyLayout, enemyStages,
  filterEnemies, historicalMap, makeEnemyIndex,
  type EnemyEntry, type EnemyScope,
} from "@/lib/enemy-catalog";
import { BossDifficultyControl } from "./BossDifficultyControl";
import { useBossDifficulty } from "./BossDifficultyProvider";
import { CatalogLink } from "./CatalogLink";
import { EnemyCatalogNav } from "./EnemyCatalogNav";
import { EnemyPortrait } from "./EnemyPortrait";
import { EstimateMark } from "./EstimateMark";
import { FadeInImage } from "./FadeInImage";

const focus = "focus-visible:outline-none focus-visible:underline focus-visible:underline-offset-4";
const option = `min-h-11 touch-manipulation rounded-control border border-line bg-surface-3 px-2 text-sm text-foreground-secondary transition-colors hover:border-line-strong hover:text-foreground-strong aria-pressed:border-line-active aria-pressed:bg-surface-active aria-pressed:font-medium aria-pressed:text-foreground-strong ${focus}`;
const textOption = `min-h-11 min-w-11 px-1 text-sm text-foreground-muted hover:text-foreground-strong aria-pressed:font-semibold aria-pressed:text-foreground-strong ${focus}`;
const kindClass = {
  boss: "text-accent", elite: "text-rarity-epic brightness-125",
  captain: "text-rarity-rare brightness-125", normal: "text-foreground-muted",
};
const portraitTint = {
  boss: "from-rarity-legendary/20", elite: "from-rarity-epic/20",
  captain: "from-rarity-rare/20", normal: "from-rarity-common/10",
};
const noMonsters: HunterMonster[] = [];
const noBosses: Boss[] = [];
const noTower: Enemy[] = [];

type RowContext = { map: string; area: string; source: EnemyScope | "tower" };

function EnemyRows({ entries, ...context }: RowContext & { entries: EnemyEntry[] }) {
  // 同一组可见卡片里仍有同名、同类的敌人时，才在悬停提示中区分身份。
  const key = (entry: EnemyEntry) => `${entry.kind}/${entry.data.title}`;
  const counts = new Map<string, number>();
  for (const entry of entries) counts.set(key(entry), (counts.get(key(entry)) ?? 0) + 1);
  return (
    <div className={`grid gap-2 @min-[44rem]:grid-cols-3 @min-[54rem]:gap-3 @min-[69rem]:grid-cols-4 ${
      context.area ? "@min-[19.5rem]:grid-cols-2" : "@min-[31rem]:grid-cols-2"
    }`}>
      {entries.map(entry => (
        <EnemyRow key={entry.href} entry={entry} duplicate={counts.get(key(entry))! > 1} {...context} />
      ))}
    </div>
  );
}

function EnemyRow({ entry, map, area, source, duplicate }: RowContext & { entry: EnemyEntry; duplicate: boolean }) {
  const { withDifficulty, difficulty } = useBossDifficulty();
  const regional = map ? enemyAreaHealth(entry, map, difficulty) : [];
  const params = new URLSearchParams();
  if (entry.source !== "td") {
    if (map) params.set("map", map);
    if (area) params.set("area", area);
  }
  if (source === "all" || source === "tower") params.set("from", source);
  const href = params.size ? `${entry.href}?${params}` : entry.href;
  const id = entry.source !== "bosses" && duplicate ? entry.data.monster_id : undefined;
  const isTower = entry.source === "td";
  const single = !!area && regional.length === 1 && !regional[0].phase;
  const phaseArea = !area && regional.length > 1 && regional.every(row => row.phase && row.area === regional[0].area)
    ? regional[0].area : "";

  return (
    <CatalogLink href={isTower ? href : withDifficulty(href)} prefetch={false}
      title={id ? `${entry.data.title} · ID ${id}` : undefined}
      className={`group @container/enemy flex min-w-0 overflow-hidden rounded-card border border-line-subtle bg-surface-2 transition-colors hover:border-line-strong hover:bg-surface-3 focus-visible:outline-none ${
        regional.length > 1 ? "@max-[31rem]:col-span-full" : ""
      }`}>
      <span className={`flex w-1/3 max-w-25 shrink-0 items-end bg-linear-to-r to-transparent @max-[19.5rem]/catalog:w-16 ${portraitTint[entry.kind]}`}>
        <EnemyPortrait image={entry.image} />
      </span>
      <span className="flex min-h-25 min-w-0 grow flex-col justify-center gap-1.5 p-3
        @max-[14rem]/enemy:min-h-20 @max-[14rem]/enemy:gap-1 @max-[14rem]/enemy:px-1.5 @max-[14rem]/enemy:py-2
        @max-[19.5rem]/catalog:min-h-16 @max-[19.5rem]/catalog:gap-1 @max-[19.5rem]/catalog:py-1.5">
        <span className="flex flex-wrap items-baseline gap-x-2 @max-[14rem]/enemy:flex-col-reverse">
          <strong className="text-base leading-snug font-semibold text-foreground-strong group-hover:text-accent-prose group-focus-visible:underline group-focus-visible:underline-offset-4 @max-[14rem]/enemy:text-sm">
            {entry.data.title}
          </strong>
          <span className={`text-xs ${kindClass[entry.kind]}`}>{isTower && source === "all" && "塔防"}{ENEMY_KINDS[entry.kind]}</span>
        </span>
        {regional.length ? (
          <span className="grid gap-y-0.5 text-sm leading-5 tabular-nums">
            {phaseArea && <span className="text-xs text-foreground-muted">{phaseArea}</span>}
            {regional.map(row => (
              <span key={`${row.area}/${row.phase ?? ""}`}
                className={`flex items-baseline gap-x-2 ${single ? "" : "justify-between"}`}>
                <span className={`text-foreground-muted ${single ? "@max-[14rem]/enemy:sr-only" : ""}`}>
                  {area || phaseArea ? row.phase ?? "血量" : [row.area, row.phase].filter(Boolean).join(" · ")}
                </span>
                <span className="shrink-0 whitespace-nowrap">
                  {!single && <span className="sr-only">血量 </span>}
                  {row.health == null ? <span className="text-xs text-foreground-muted">待核实</span> : (
                    <span className={single ? "text-xl font-semibold text-foreground-strong @max-[14rem]/enemy:text-base" : "font-medium text-foreground"}>
                      {row.health.toLocaleString("zh-CN")}
                    </span>
                  )}
                  {row.estimated && <EstimateMark />}
                </span>
              </span>
            ))}
          </span>
        ) : <EnemySummary entry={entry} />}
      </span>
    </CatalogLink>
  );
}

function EnemySummary({ entry }: { entry: EnemyEntry }) {
  const { difficulty } = useBossDifficulty();
  const health = enemyHealth(entry, difficulty);
  const info = entry.maps.length > 2 ? `${entry.maps[0]}等 ${entry.maps.length} 图` : entry.maps.join("、");
  return (
    <>
      {info && <span className="text-xs text-foreground-muted" title={entry.maps.join("、")}>{info}</span>}
      <span className="flex flex-wrap items-baseline gap-x-3 text-xs leading-5 text-foreground-muted tabular-nums">
        <span className="wrap-anywhere">{health.title} <span className="text-sm font-medium text-foreground">{health.label}</span>
          {"estimated" in health && health.estimated && <EstimateMark />}
          {health.partial && <span title="仅部分区域有血量数据" aria-label="仅部分区域有血量数据"> *</span>}
        </span>
        {entry.source === "td" && entry.data.attack != null && Number(entry.data.attack) >= 0 && (
          <span>攻击 <span className="text-sm font-medium text-foreground">{entry.data.attack}</span></span>
        )}
      </span>
    </>
  );
}

function MapOptions({ label, names, map, onSelect }: {
  label: string; names: string[]; map: string; onSelect: (name: string) => void;
}) {
  if (!names.length) return null;
  return (
    <div role="group" aria-label={label + "地图"} className="flex items-start gap-3">
      <span className="w-9 shrink-0 text-base leading-[2.75rem] font-semibold text-foreground-secondary">{label}</span>
      <div className="grid min-w-0 grow grid-cols-6 gap-2 @max-[45rem]:gap-x-1">
        {names.map(name => (
          <button key={name} type="button" aria-pressed={map === name} className={`${option} @max-[48rem]:px-0`}
            onClick={() => onSelect(map === name ? "" : name)}>
            {name}{historicalMap(name) && <span className="text-xs text-foreground-subtle @max-[41rem]:block @min-[41rem]:ml-1">历史</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

export function EnemyCatalog({ scope, bosses = noBosses, monsters = noMonsters, tower = noTower, embedded = false }: {
  scope: EnemyScope; bosses?: Boss[]; monsters?: HunterMonster[]; tower?: Enemy[]; embedded?: boolean;
}) {
  const { entries, maps } = useMemo(() => makeEnemyIndex(bosses, monsters, tower), [bosses, monsters, tower]);
  const { difficulty } = useBossDifficulty();
  const params = useEnemyQuery();
  const query = params.get("q") ?? "";
  const requestedMap = params.get("map") ?? "";
  const map = maps.hunter.includes(requestedMap) || maps.tower.includes(requestedMap) ? requestedMap : "";
  const kinds = ENEMY_ORDER.filter(kind => entries.some(entry => entry.kind === kind));
  const supports = (name: string, type: string) => !name || entries.some(entry => entry.kind === type && entry.maps.includes(name));
  const kind = kinds.find(item => item === params.get("kind") && supports(map, item)) ?? "";
  const selectMap = (name: string) => setFilters({ map: name, area: "", kind: supports(name, kind) ? kind : "" });
  const requestedArea = params.get("area") ?? "";
  const areas = enemyAreaOptions(entries, map, difficulty, requestedArea);
  const area = areas.includes(requestedArea) ? requestedArea : "";
  const byStage = scope === "monsters" && params.get("view") === "stages";
  const matches = filterEnemies(entries, { query, map, area, kind: "" }, difficulty);
  const results = kind ? matches.filter(entry => entry.kind === kind) : matches;
  const stages = byStage ? enemyStages(results, difficulty, map, area) : null;
  const hasEstimates = results.some(entry => entry.source === "monsters"
    && entry.data.appearances.some(row => row.estimated?.includes(difficulty)));
  const hasHunter = scope !== "td" && !maps.tower.includes(map);
  const image = getLcMapImagePath(map);
  const layout = enemyLayout(map, difficulty);
  const noEntrance = maps.hunter.includes(map) && !layout;
  const oldDifficulty = !historicalMap(map) && layout?.historical;
  useEffect(() => { if (!embedded) restoreCatalogNavigation(); }, [embedded]);

  const search = (
    <div className={`flex min-w-0 items-center gap-1 ${embedded ? "mb-3" : "ml-auto max-w-80 flex-1"}`}>
      <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-control border border-line-subtle bg-surface-inset pl-2 text-foreground-muted transition-colors hover:border-line has-[:focus-visible]:border-line-active @min-[38rem]:pl-3">
        <Search size={17} aria-hidden className="shrink-0 @max-[19.5rem]:hidden" />
        <input type="search" value={query} onChange={event => setFilters({ q: event.target.value })}
          aria-label="搜索敌人" placeholder="名称、地图、ID"
          className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-foreground-subtle @max-[45rem]:placeholder:text-sm" />
        {query && (
          <button type="button" aria-label="清空搜索" className="flex size-10 shrink-0 items-center justify-center rounded-control hover:text-foreground-strong focus-visible:bg-surface-3 focus-visible:outline-none"
            onClick={() => setFilters({ q: "" })}><X size={16} aria-hidden /></button>
        )}
      </div>
      {(query || kind || map) && (
        <button type="button" aria-label="重置筛选" title="重置筛选"
          className={`${textOption} inline-flex items-center justify-center gap-1 rounded-control focus-visible:bg-surface-3 focus-visible:text-foreground-strong`}
          onClick={() => setFilters({ q: "", map: "", area: "", kind: "" })}>
          <RotateCcw aria-hidden size={16} /><span className="hidden @min-[62rem]:inline">重置</span>
        </button>
      )}
    </div>
  );
  const mapPicker = (
    <div className={`relative flex-1 @min-[19.5rem]:max-w-40 @min-[38rem]:hidden ${map ? "min-w-26" : "min-w-20"}`}>
      <select aria-label="地图" value={map} onChange={e => selectMap(e.target.value)}
        className={`${option} w-full appearance-none pr-6 focus-visible:border-line-active @max-[22rem]:pr-4 @max-[22rem]:pl-1 @max-[22rem]:text-[13px]`}>
        <option value="">全部地图</option>
        {maps.hunter.length > 0 && (
          <optgroup label="猎场">
            {maps.hunter.map(name => <option key={name} value={name}>{name}{historicalMap(name) && " 历史"}</option>)}
          </optgroup>
        )}
        {maps.tower.length > 0 && (
          <optgroup label="塔防">
            {maps.tower.map(name => <option key={name}>{name}</option>)}
          </optgroup>
        )}
      </select>
      <ChevronDown size={14} aria-hidden className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-foreground-muted @max-[22rem]:right-0.5" />
    </div>
  );
  const difficultyControl = hasHunter && (
    <BossDifficultyControl compact label="猎场血量难度" bossOnly={!!layout && !enemyLayout(map, "overlimit")}
      className="ml-auto flex shrink-0 @max-[19.5rem]:grow" />
  );

  return (
    <div className="@container/catalog">
      {embedded ? search : <EnemyCatalogNav active={scope}>{search}</EnemyCatalogNav>}
      <section aria-label="筛选敌人">
        <div className="hidden gap-2 rounded-panel border border-line bg-surface-2 p-4 @min-[38rem]:grid">
          <MapOptions label="猎场" names={maps.hunter} map={map} onSelect={selectMap} />
          <MapOptions label="塔防" names={maps.tower} map={map} onSelect={selectMap} />
        </div>
        {image && (
          <div className="relative isolate overflow-hidden rounded-panel border border-line bg-surface-2 px-2 py-2 @min-[38rem]:mt-3 @min-[38rem]:px-5 @min-[38rem]:py-3">
            <FadeInImage key={image} src={getAssetPath(image)} alt="" fill sizes="(max-width: 1280px) 100vw, 1280px"
              className="-z-20 object-cover object-[center_45%]" />
            <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-r from-surface-1/90 via-surface-1/20 to-surface-1/55" />
            <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-surface-1/95 to-transparent" />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="hidden text-2xl font-bold text-foreground-strong @min-[38rem]:block">
                {map}
                {(historicalMap(map) || oldDifficulty) && <span className="ml-2 text-sm font-normal text-foreground-secondary">{oldDifficulty ? "历史超限入口" : "历史地图"}</span>}
              </h2>
              {mapPicker}
              {difficultyControl}
            </div>
            {oldDifficulty && <p className="mt-1 text-xs text-foreground-secondary @min-[38rem]:hidden">历史超限入口</p>}
            {areas.length > 0 && (
              <div role="group" aria-label="区域" className={`-mb-2 flex flex-wrap gap-x-3 @min-[38rem]:-mb-3 @min-[38rem]:gap-x-5 ${
                areas.length === 5 ? "@max-[24rem]:grid @max-[24rem]:grid-cols-3 @max-[24rem]:justify-items-center" : "@max-[20rem]:gap-x-1.5"
              }`}>
                {["", ...areas].map(name => (
                  <button type="button" key={name} aria-label={name || "全部区域"} aria-pressed={area === name}
                    className={`min-h-11 min-w-11 border-b-2 border-transparent text-sm text-foreground-secondary hover:text-foreground-strong aria-pressed:border-accent aria-pressed:font-semibold aria-pressed:text-accent @max-[22rem]:text-[13px] ${focus}`}
                    onClick={() => setFilters({ area: name })}>
                    {name || <>全部<span className="@max-[22rem]:hidden">区域</span></>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="my-3 flex flex-wrap items-center gap-2 @max-[19.5rem]:gap-x-1 @min-[38rem]:gap-x-4">
          {!image && (
            <div className={`flex flex-wrap items-center gap-2 @min-[38rem]:ml-auto ${hasHunter ? "basis-full @min-[38rem]:basis-auto" : "@min-[38rem]:hidden"}`}>
              {mapPicker}
              {difficultyControl}
            </div>
          )}
          <div role="group" aria-label="敌人类型" className="flex gap-1 @max-[19.5rem]:gap-0.5 @min-[38rem]:-order-1 @min-[38rem]:gap-2">
            {(["", ...kinds] as const).map(item => {
              const count = item ? matches.filter(entry => entry.kind === item).length : matches.length;
              const name = item ? ENEMY_KINDS[item] : "全部";
              return (
                <button key={item} type="button" aria-label={name} aria-pressed={kind === item}
                  disabled={!!item && !supports(map, item)}
                  className={`${option} min-w-11 disabled:cursor-default disabled:opacity-50 @max-[38rem]:px-1 @min-[38rem]:px-3`}
                  onClick={() => setFilters({ kind: kind === item ? "" : item })}>
                  {name}<span className={`ml-1 text-xs text-foreground-muted tabular-nums ${kind !== item ? "@max-[38rem]:hidden" : "@max-[19.5rem]:hidden"}`}>{count}</span>
                </button>
              );
            })}
          </div>
          <p role="status" className="sr-only">{area && `${area} · `}共 {noEntrance ? 0 : stages?.count ?? results.length} 个敌人</p>
          {scope === "monsters" && (
            <div role="group" aria-label="列表排列" className={`ml-auto flex gap-1 @max-[19.5rem]:gap-0 ${image ? "" : "@min-[38rem]:-order-1 @min-[38rem]:ml-0"}`}>
              <button type="button" aria-label="按敌人" aria-pressed={!byStage} onClick={() => setFilters({ view: "" })} className={textOption}>
                <span className="@max-[19.5rem]:hidden">按</span>敌人
              </button>
              <button type="button" aria-label="按关卡" aria-pressed={byStage} onClick={() => setFilters({ view: "stages" })} className={textOption}>
                <span className="@max-[19.5rem]:hidden">按</span>关卡
              </button>
            </div>
          )}
        </div>
      </section>
      {noEntrance ? (
        <p className="border-t border-line py-16 text-center text-sm text-foreground-muted">该地图没有此难度的入口，请切换难度</p>
      ) : !results.length ? (
        <p className="border-t border-line py-16 text-center text-sm text-foreground-muted">
          {area && !query && !kind ? "当前难度下，该区域暂无已确认的出场记录" : "没有符合条件的敌人"}
        </p>
      ) : stages && !stages.groups.length ? (
        <p className="border-t border-line py-16 text-center text-sm text-foreground-muted">当前难度没有对应关卡，请切换难度或区域</p>
      ) : stages ? (
        stages.groups.map(group => (
          <section key={group.id} className="mb-8">
            {!map && <h2 className="border-b border-line pb-2 text-xl font-bold text-foreground-strong">
              {group.name}{historicalMap(group.name) && <span className="ml-2 text-sm font-normal text-foreground-muted">历史地图</span>}
            </h2>}
            {!group.supported && <p className="py-4 text-sm text-foreground-muted">该地图没有此难度的入口</p>}
            {group.sections.map(section => (
              <section key={section.area} className="mt-4">
                <h3 className="mb-2 text-lg font-semibold text-foreground-strong"><span className="mr-2 text-sm font-normal text-foreground-muted">{section.number && `第 ${section.number} 关`}</span>{section.area}</h3>
                <EnemyRows source={scope} map={group.name} area={section.area} entries={section.entries} />
              </section>
            ))}
          </section>
        ))
      ) : (
        <EnemyRows source={embedded ? "tower" : scope} entries={results} map={map} area={area} />
      )}
      {hasHunter && !noEntrance && results.length > 0 && <p className="mt-6 text-xs leading-6 text-foreground-subtle">
        {map || byStage ? "仅列出当前难度有出场依据的敌人。" : "选择猎场地图可查看各区域血量。多阶段首领用斜线分隔。"}
        {hasEstimates && "「推算」表示缺少区域倍率，按 1 计算。"}
      </p>}
    </div>
  );
}
