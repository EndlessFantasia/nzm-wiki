"use client";

import Link from "next/link";
import { setFilters, useEnemyQuery } from "@/hooks/useEnemyQuery";
import { BOSS_DIFFICULTIES } from "@/lib/boss-health";
import { ENEMY_KINDS, enemyLayout, historicalMap } from "@/lib/enemy-catalog";
import type { HunterMonster, MonsterAppearance } from "@/lib/hunter-monster-health";
import type { Enemy } from "@/types";
import { useBossDifficulty } from "./BossDifficultyProvider";
import { EnemyBackLink } from "./EnemyCatalogNav";
import { EnemyPortrait } from "./EnemyPortrait";
import { EstimateMark } from "./EstimateMark";

const focus = "focus-visible:underline focus-visible:underline-offset-4 focus-visible:outline-none";
const difficulties = [...BOSS_DIFFICULTIES].reverse();

function Heading({ title, image, id, kind, description, nickname }: {
  title: string; image?: string; id?: number; kind: string; description?: string; nickname?: string;
}) {
  return (
    <header className="mb-7 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 sm:gap-x-6">
      <div className="sm:row-span-2"><EnemyPortrait image={image} large /></div>
      <div className="min-w-0 sm:self-end">
        <p className="text-sm text-foreground-muted">{kind}{id && <span className="ml-3 text-xs text-foreground-subtle">ID {id}</span>}</p>
        <h1 className="mt-2 text-balance text-2xl font-bold text-foreground-strong sm:text-3xl">{title}</h1>
        {nickname && <p className="mt-1 text-sm text-foreground-secondary">别名　{nickname}</p>}
      </div>
      {description && <p className="col-span-full text-sm leading-7 text-foreground-secondary sm:col-span-1 sm:self-start sm:text-base">{description}</p>}
    </header>
  );
}

function RegionHealth({ name, rows, area }: { name: string; rows: MonsterAppearance[]; area: string }) {
  const { difficulty } = useBossDifficulty();
  const columns = difficulties.map(d => ({ ...d, layout: enemyLayout(name, d.value) }));
  const order = enemyLayout(name, difficulty)?.areas ?? [];
  const rank = (row: MonsterAppearance) => {
    const index = order.indexOf(row.area);
    return index < 0 ? Infinity : index;
  };
  return (
    <section className="mt-5">
      <h3 className="mb-2 text-lg font-semibold text-foreground-strong">
        {name}{historicalMap(name) && <span className="ml-2 text-sm font-normal text-foreground-muted">历史地图</span>}
      </h3>
      <table className="w-full table-fixed text-right text-xs tabular-nums sm:text-sm">
        <thead className="border-y border-line bg-surface-2 text-foreground-muted">
          <tr>
            <th scope="col" className="w-1/5 py-2 pl-1 text-left font-medium sm:w-1/4 sm:pl-3">区域</th>
            {columns.map(({ value, label, layout }) => (
              <th key={value} scope="col" className={`py-2 pr-1 font-medium sm:pr-3 ${difficulty === value ? "text-accent" : ""}`}>
                {label}{layout?.historical && !historicalMap(name) && <span className="whitespace-nowrap text-xs text-foreground-muted max-sm:block sm:ml-1">历史</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...rows].sort((a, b) => rank(a) - rank(b)).map(row => (
            <tr key={row.area} className={`border-b border-line-subtle ${area === row.area ? "bg-surface-active" : "hover:bg-surface-2"}`}>
              <th scope="row" className="py-3 pl-1 text-left font-normal text-foreground-secondary sm:pl-3">{row.area}</th>
              {columns.map(({ value }) => {
                const hp = row.health[value];
                return (
                  <td key={value} className={`py-3 pr-1 sm:pr-3 max-[360px]:tracking-tight ${hp == null
                    ? "text-foreground-subtle" : difficulty === value ? "text-accent" : "text-foreground-strong"}`}>
                    {hp?.toLocaleString("zh-CN") ?? (row.source_plans[value] != null ? "待核实" : "—")}
                    {row.estimated?.includes(value) && <EstimateMark />}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function HunterMonsterDetail({ monster, children }: { monster: HunterMonster; children: React.ReactNode }) {
  const params = useEnemyQuery();
  const appearances = monster.appearances.filter(row => Object.keys(row.source_plans).length > 0);
  const maps = [...new Set(appearances.map(row => row.map))];
  const map = maps.find(name => name === params.get("map")) ?? "";
  const { difficulty, setDifficulty } = useBossDifficulty();
  return (
    <div className="mx-auto max-w-4xl">
      <EnemyBackLink section="monsters" />
      <Heading title={monster.title} image={monster.image} id={monster.monster_id}
        kind={`猎场 · ${ENEMY_KINDS[monster.kind]}`}
        description={monster.description === `猎场${ENEMY_KINDS[monster.kind]}怪物` ? undefined : monster.description} />
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
        <h2 className="text-xl font-semibold text-foreground-strong">血量与分布</h2>
        <div role="group" aria-label="突出显示难度" className="flex">
          {difficulties.map(({ value, label }) => (
            <button key={value} type="button" aria-pressed={difficulty === value} onClick={() => setDifficulty(value)}
              className={`min-h-11 min-w-11 text-sm text-foreground-muted hover:text-foreground-strong aria-pressed:font-semibold aria-pressed:text-accent ${focus}`}>{label}</button>
          ))}
        </div>
      </div>
      {maps.length > 1 && (
        <nav aria-label="出现地图" className="mt-4 flex flex-wrap gap-2">
          {["", ...maps].map(name => (
            <button key={name} type="button" aria-pressed={name === map} onClick={() => setFilters({ map: name, area: "" })}
              className={`min-h-11 rounded-control border border-line bg-surface-3 px-3 text-sm text-foreground-secondary hover:border-line-strong aria-pressed:border-line-active aria-pressed:bg-surface-active aria-pressed:text-foreground-strong ${focus}`}>
              {name || "全部地图"}
            </button>
          ))}
        </nav>
      )}
      {maps.filter(name => !map || name === map).map(name => (
        <RegionHealth key={name} name={name} area={params.get("area") ?? ""} rows={appearances.filter(row => row.map === name)} />
      ))}
      <p className="mt-4 text-xs leading-6 text-foreground-muted">
        {maps.length ? "血量为基础数值，不含增益或词缀加成；「—」表示该难度未出场。" : "暂未记录该敌人的具体出场难度与区域。"}
        {appearances.some(row => row.estimated?.length) && "标有「估算」的血量暂缺区域倍率，按基础血量估算。"}
      </p>
      <div className="prose prose-invert mt-6 text-sm text-foreground-secondary">{children}</div>
    </div>
  );
}

export function TowerEnemyDetail({ enemy }: { enemy: Enemy }) {
  const stats = [
    ["血量", enemy.hp], ["基础血量", enemy.base_hp], ["攻击力", enemy.attack], ["击杀金币", enemy.kill_money],
    ["攻击范围", enemy.attack_range], ["索敌范围", enemy.search_range], ["重量", enemy.weight],
  ] as const;
  return (
    <>
      <EnemyBackLink section="td" />
      <Heading title={enemy.title} image={`/icons/enemies/${enemy.iconPrefix}/${enemy.slug}.png`} id={enemy.monster_id}
        kind={`塔防 · ${ENEMY_KINDS[enemy.type]}`} nickname={enemy.nickname} description={enemy.description} />
      <h2 className="mb-3 text-xl font-semibold text-foreground-strong">属性</h2>
      <dl className="grid grid-cols-2 gap-x-6 border-t border-line text-sm sm:grid-cols-3">
        {stats.map(([label, value]) => value != null && value !== "" && value !== "-" && Number(value) !== -1 && (
          <div key={label} className="flex flex-wrap justify-between gap-1 border-b border-line-subtle py-3">
            <dt className="text-foreground-muted">{label}</dt>
            <dd className="font-semibold tabular-nums text-foreground-strong">{value.toLocaleString("zh-CN")}</dd>
          </div>
        ))}
      </dl>
      {enemy.base_hp != null && <p className="mt-2 text-sm text-foreground-muted">当前展示为基础血量，关卡内的实际血量待实测补充。</p>}
      <h2 className="mt-7 mb-2 text-xl font-semibold text-foreground-strong">出现地图</h2>
      <div className="flex flex-wrap gap-x-5">
        {[enemy.map ?? []].flat().map(name => (
          <Link key={name} href={`/enemies/td?map=${encodeURIComponent(name)}`}
            className={`inline-flex min-h-11 items-center text-sm text-accent-prose hover:underline ${focus}`}>{name}</Link>
        ))}
      </div>
    </>
  );
}
