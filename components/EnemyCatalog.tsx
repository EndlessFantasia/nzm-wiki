"use client";

import { useEffect, useMemo } from "react";
import { Search } from "lucide-react";
import { setFilters, useEnemyQuery } from "@/hooks/useEnemyQuery";
import type { Boss, Enemy } from "@/types";
import type { HunterMonster } from "@/lib/hunter-monster-health";
import { BOSS_DIFFICULTIES } from "@/lib/boss-health";
import { restoreCatalogNavigation } from "@/lib/catalog-navigation";
import {
  ENEMY_KINDS, ENEMY_ORDER, enemyAreaHealth, enemyAreaOptions, enemyHealth, enemyLayout, enemyStages,
  filterEnemies, historicalMap, makeEnemyIndex,
  type EnemyEntry, type EnemyScope,
} from "@/lib/enemy-catalog";
import { useBossDifficulty } from "./BossDifficultyProvider";
import { CatalogLink } from "./CatalogLink";
import { EnemyCatalogNav } from "./EnemyCatalogNav";
import { EnemyPortrait } from "./EnemyPortrait";
import { EstimateMark } from "./EstimateMark";

const focus = "focus-visible:outline-none focus-visible:underline focus-visible:underline-offset-4";
const option = `min-h-11 cursor-pointer rounded-control border border-line bg-surface-3 px-1 text-sm text-foreground-secondary hover:border-line-strong aria-pressed:border-line-active aria-pressed:bg-surface-active aria-pressed:text-foreground-strong ${focus}`;
const textOption = `min-h-11 px-1 text-sm text-foreground-muted hover:text-foreground-strong aria-pressed:font-semibold aria-pressed:text-accent ${focus}`;
const kindClass = { boss: "text-accent", elite: "text-rarity-epic", captain: "text-rarity-rare", normal: "text-foreground-muted" };
const grid = "grid gap-x-4 @min-[32rem]:grid-cols-2 @min-[47rem]:grid-cols-3 @min-[62rem]:grid-cols-4";
const noMonsters: HunterMonster[] = [];
const noBosses: Boss[] = [];
const noTower: Enemy[] = [];

type RowContext = { map: string; area: string; source: EnemyScope | "tower" };

function EnemyRows({ entries, ...context }: RowContext & { entries: EnemyEntry[] }) {
  // 同一组可见卡片里仍有同名、同类的敌人时，才在悬停提示中区分身份。
  const key = (entry: EnemyEntry) => `${entry.kind}/${entry.data.title}`;
  const counts = new Map<string, number>();
  for (const entry of entries) counts.set(key(entry), (counts.get(key(entry)) ?? 0) + 1);
  return entries.map(entry => (
    <EnemyRow key={entry.href} entry={entry} duplicate={counts.get(key(entry))! > 1} {...context} />
  ));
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

  return (
    <CatalogLink href={isTower ? href : withDifficulty(href)} prefetch={false}
      title={id ? `${entry.data.title} · ID ${id}` : undefined}
      className="group flex min-w-0 items-center gap-3 border-b border-line-subtle py-3 hover:bg-surface-2 focus-visible:outline-none">
      <EnemyPortrait image={entry.image} />
      <span className={`grid min-w-0 grow items-center gap-y-1 ${regional.length ? "" : "@max-[32rem]:grid-cols-[1fr_auto] @max-[32rem]:gap-x-1"}`}>
        <span className="flex flex-wrap items-baseline gap-x-2">
          <strong className="text-base text-foreground-strong group-hover:text-accent-prose group-focus-visible:underline group-focus-visible:underline-offset-4">
            {entry.data.title}
          </strong>
          {regional.length > 0 && <span className={`text-xs ${kindClass[entry.kind]}`}>{ENEMY_KINDS[entry.kind]}</span>}
        </span>
        {regional.length ? (
          <span className="grid gap-y-0.5 text-sm leading-5 tabular-nums @min-[32rem]:max-w-44">
            {regional.map(row => (
              <span key={`${row.area}/${row.phase ?? ""}`}
                className={`flex items-baseline gap-2 ${!area || regional.length > 1 ? "justify-between" : ""}`}>
                <span className="text-foreground-muted">
                  {area ? row.phase ?? "血量" : [row.area, row.phase].filter(Boolean).join(" · ")}
                </span>
                <span className={row.health == null ? "shrink-0 text-xs text-foreground-muted" : "shrink-0 text-foreground"}>
                  {(!area || row.phase) && <span className="sr-only">血量 </span>}{row.health?.toLocaleString("zh-CN") ?? "待核实"}
                  {row.estimated && <EstimateMark />}
                </span>
              </span>
            ))}
          </span>
        ) : <EnemySummary entry={entry} showMode={source === "all"} />}
      </span>
    </CatalogLink>
  );
}

function EnemySummary({ entry, showMode }: { entry: EnemyEntry; showMode: boolean }) {
  const { difficulty } = useBossDifficulty();
  const health = enemyHealth(entry, difficulty);
  const info = entry.maps.length > 2 ? `${entry.maps[0]}等 ${entry.maps.length} 图` : entry.maps.join("、");
  return (
    <>
      <span className="block text-xs leading-5 text-foreground-muted @max-[32rem]:col-start-1">
        <span className={kindClass[entry.kind]}>{entry.source === "td" && showMode && "塔防"}{ENEMY_KINDS[entry.kind]}</span>
        {info && <span title={entry.maps.join("、")}> · {info}</span>}
      </span>
      <span className="text-xs leading-5 tabular-nums text-foreground-muted @max-[32rem]:col-start-2 @max-[32rem]:row-span-2 @max-[32rem]:row-start-1 @max-[32rem]:max-w-28 @max-[32rem]:text-right">
        <span className="@max-[32rem]:block">{health.title} <span className="text-foreground-secondary">{health.label}</span>
          {"estimated" in health && health.estimated && <EstimateMark />}
          {health.partial && <span title="仅部分区域有血量数据" aria-label="仅部分区域有血量数据"> *</span>}
        </span>
        {entry.source === "td" && entry.data.attack != null && Number(entry.data.attack) >= 0 && (
          <span className="ml-3">攻击 <span className="text-foreground-secondary">{entry.data.attack}</span></span>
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
    <div role="group" aria-label={label + "地图"} className="hidden items-start gap-3 @min-[38rem]:flex">
      <span className="w-9 shrink-0 text-base font-medium leading-[2.75rem] text-foreground-secondary">{label}</span>
      <div className="grid min-w-0 grow grid-cols-6 gap-2 @max-[45rem]:gap-x-1">
        {names.map(name => (
          <button key={name} type="button" aria-pressed={map === name} className={`${option} @max-[45rem]:px-0`}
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
  const { difficulty, setDifficulty } = useBossDifficulty();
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
  const results = filterEnemies(entries, { query, map, area, kind }, difficulty);
  const stages = byStage ? enemyStages(results, difficulty, map, area) : null;
  const hasEstimates = results.some(entry => entry.source === "monsters"
    && entry.data.appearances.some(row => row.estimated?.includes(difficulty)));
  const hasHunter = scope !== "td" && !maps.tower.includes(map);
  const layout = enemyLayout(map, difficulty);
  const noEntrance = maps.hunter.includes(map) && !layout;
  const oldDifficulty = !historicalMap(map) && layout?.historical;
  useEffect(() => { if (!embedded) restoreCatalogNavigation(); }, [embedded]);

  return (
    <div className="@container">
      {!embedded && <EnemyCatalogNav active={scope} />}
      <section aria-label="筛选敌人" className="grid gap-3 rounded-panel border border-line bg-surface-2 p-3 sm:p-4">
        <div className="grid gap-2 @min-[38rem]:grid-cols-2 @min-[38rem]:gap-x-5">
          <div className="flex min-w-0 flex-wrap gap-2 @max-[21rem]:flex-col">
            <label className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded-control border border-line bg-surface-inset px-2 has-[:focus-visible]:border-line-active @min-[45rem]:gap-2 @min-[45rem]:px-3">
              <Search size={17} aria-hidden className="shrink-0 text-foreground-muted" />
              <input type="search" value={query} onChange={event => setFilters({ q: event.target.value })}
                aria-label="搜索敌人" placeholder="名称、地图、ID"
                className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-foreground-subtle @max-[45rem]:placeholder:text-sm" />
            </label>
            <select aria-label="地图" value={map} onChange={e => selectMap(e.target.value)}
              className={`${option} w-2/5 shrink-0 @max-[21rem]:w-full @min-[38rem]:hidden`}>
              <option value="">全部地图</option>
              {maps.hunter.length > 0 && <optgroup label="猎场">{maps.hunter.map(name => <option key={name} value={name}>{name}{historicalMap(name) && " 历史"}</option>)}</optgroup>}
              {maps.tower.length > 0 && <optgroup label="塔防">{maps.tower.map(name => <option key={name}>{name}</option>)}</optgroup>}
            </select>
          </div>
          <div role="group" aria-label="敌人类型" className="grid auto-cols-fr grid-flow-col gap-2">
            {kinds.map(item => (
              <button key={item} type="button" className={`${option} disabled:cursor-default disabled:opacity-50`}
                aria-pressed={kind === item} disabled={!supports(map, item)}
                onClick={() => setFilters({ kind: kind === item ? "" : item })}>{ENEMY_KINDS[item]}</button>
            ))}
          </div>
        </div>
        <MapOptions label="猎场" names={maps.hunter} map={map} onSelect={selectMap} />
        <MapOptions label="塔防" names={maps.tower} map={map} onSelect={selectMap} />
        {areas.length > 0 && (
          <div role="group" aria-label="区域" className="flex items-start gap-3 border-t border-line-subtle pt-2">
            <span className="hidden w-9 shrink-0 text-base font-medium leading-[2.75rem] text-foreground-secondary @min-[38rem]:block">区域</span>
            <div className="flex flex-wrap gap-x-3 @min-[38rem]:gap-x-5">
              {["", ...areas].map(name => (
                <button type="button" key={name} className={textOption} aria-pressed={area === name}
                  onClick={() => setFilters({ area: name })}>{name || "全部区域"}</button>
              ))}
            </div>
          </div>
        )}
      </section>
      <div className="my-2 flex min-h-11 flex-wrap items-center gap-x-4 text-sm text-foreground-muted">
        <p role="status">{area && `${area} · `}共 {noEntrance ? 0 : stages?.count ?? results.length} 个敌人</p>
        {oldDifficulty && <span className="text-xs text-foreground-muted">历史超限入口</span>}
        {(query || kind || map) && (
          <button type="button" className={textOption} onClick={() => setFilters({ q: "", map: "", area: "", kind: "" })}>重置筛选</button>
        )}
        {scope === "monsters" && (
          <div role="group" aria-label="列表排列" className="flex gap-1">
            <button type="button" aria-pressed={!byStage} onClick={() => setFilters({ view: "" })} className={textOption}>按敌人</button>
            <button type="button" aria-pressed={byStage} onClick={() => setFilters({ view: "stages" })} className={textOption}>按关卡</button>
          </div>
        )}
        {hasHunter && (
          <div role="group" aria-label="猎场血量难度" className="flex items-center gap-1 @min-[32rem]:ml-auto">
            <span className="mr-1">猎场血量</span>
            {BOSS_DIFFICULTIES.map(({ value, label }) => (
              <button type="button" key={value} aria-pressed={difficulty === value} className={`${textOption} min-w-11`}
                onClick={() => setDifficulty(value)}>{label}</button>
            ))}
          </div>
        )}
      </div>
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
            <h2 className="border-b border-line pb-2 text-xl font-bold text-foreground-strong">
              {group.name}{historicalMap(group.name) && <span className="ml-2 text-sm font-normal text-foreground-muted">历史地图</span>}
            </h2>
            {!group.supported && <p className="py-4 text-sm text-foreground-muted">该地图没有此难度的入口</p>}
            {group.sections.map(section => (
              <section key={section.area} className="mt-4">
                <h3 className="mb-1 text-base font-semibold text-foreground-secondary">{section.number && `第 ${section.number} 关 · `}{section.area}</h3>
                <div className={grid}>
                  <EnemyRows source={scope} map={group.name} area={section.area} entries={section.entries} />
                </div>
              </section>
            ))}
          </section>
        ))
      ) : (
        <div className={`${grid} border-t border-line`}>
          <EnemyRows source={embedded ? "tower" : scope} entries={results} map={map} area={area} />
        </div>
      )}
      {hasHunter && !noEntrance && results.length > 0 && <p className="mt-6 text-xs leading-6 text-foreground-subtle">
        {map || byStage ? "仅列出当前难度有出场依据的敌人。" : "选择猎场地图可查看各区域血量。多阶段首领用斜线分隔。"}
        {hasEstimates && "「推算」表示缺少区域倍率，按 1 计算。"}
      </p>}
    </div>
  );
}
