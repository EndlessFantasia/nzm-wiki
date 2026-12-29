"use client";

import Link from "next/link";
import { useState } from "react";
import { TrapImage } from "@/components/TrapCard";
import { formatStat, percent, seconds, simulateTrap, TRAP_LEVELS, type TrapInput, type TrapLevel } from "@/lib/trap-combat";
import type { TechTree } from "@/lib/trap-tech";
import type { Trap } from "@/types";
import { action, active, idle, LevelPicker, TechControls, useTechPlan, useTrapChoices } from "./TrapControls";
import { TrapFormula, TrapScenario } from "./TrapScenario";

export function TrapDetail({ trap, tree }: { trap: Trap; tree: TechTree }) {
  const [level, setLevel] = useState<TrapLevel>(4);
  const [input, setInput] = useState<TrapInput>({});
  const state = useTechPlan(tree);
  const { choices, save, remove } = useTrapChoices(tree.season);
  const choice = choices.get(trap.slug);
  const same = choice?.level === level && JSON.stringify(choice.input) === JSON.stringify(input);
  const full = !choice && choices.size >= 4;
  const { profile } = trap;
  const ordinary = { ...state.sim, selected: [] };
  const result = simulateTrap(trap, level, state.sim, input);
  const base = simulateTrap(trap, level, ordinary, input);
  const columns = profile ? TRAP_LEVELS.map(n => simulateTrap(trap, n, ordinary)!.fields) : [];
  const attributes = [
    ["建造", `${trap.price} 金币`],
    ["占地", trap.area.replace("x", " × ")],
    ...(trap.range ? [["范围约", `${trap.range} 格`]] : []),
    ...(profile?.limit ? [["限放", `${profile.limit} 台`]] : []),
  ];
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-sm text-accent-prose">
        <Link href="/tower-defense#traps" className="hover:underline focus-visible:underline">← 塔防陷阱</Link>
        <Link href={choices.size ? "/tower-defense/compare#selected" : "/tower-defense/compare"}
          className="hover:underline focus-visible:underline">
          {choices.size ? `查看对比（${choices.size}/4）` : "对比陷阱 DPS"} →
        </Link>
      </div>
      <header className="flex flex-col-reverse gap-4 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold text-foreground-strong">{trap.title}</h1>
            <span className="rounded-badge bg-surface-3 px-2 py-1 text-sm text-foreground-secondary">{trap.position} · {profile?.role ?? trap.tag}</span>
          </div>
          <p className="mt-3 max-w-2xl leading-7 text-foreground-secondary">{trap.description}</p>
          <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {attributes.map(([label, value]) => (
              <div key={label} className="flex items-baseline gap-2">
                <dt className="text-foreground-muted">{label}</dt>
                <dd className="font-medium tabular-nums text-foreground-strong">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <TrapImage name={trap.title} className="mx-auto size-32 shrink-0 sm:mx-4 sm:size-40" />
      </header>

      {profile && result && base && (
        <div className="mt-6 grid items-start gap-6 @min-[900px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <section className="min-w-0 rounded-panel border border-line bg-surface-2 p-4 sm:p-5" aria-label="陷阱效果试算">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-foreground-strong">效果试算</h2>
              <LevelPicker level={level} onChange={setLevel} />
            </div>
            <TechControls state={state} />
            <div className="my-4 border-y border-line-subtle py-4">
              <div className="flex flex-wrap items-end gap-x-6 gap-y-3 tabular-nums">
                <div aria-live="polite">
                  <div className="text-sm text-foreground-secondary">{result.summary[0]} · {profile.basis}</div>
                  <div className="mt-1 text-3xl font-bold text-accent">{result.summary[1]}</div>
                </div>
                {result.damage !== null && result.dps !== null && <div>
                  <div className="text-xs text-foreground-muted">{result.unit}</div>
                  <div className="mt-1 text-lg font-medium">{formatStat(result.damage)}</div>
                </div>}
                {result.period !== null && <div>
                  <div className="text-xs text-foreground-muted">折算间隔</div>
                  <div className="mt-1 text-lg font-medium">{seconds(result.period)}</div>
                </div>}
                <div>
                  <div className="text-xs text-foreground-muted">累计金币</div>
                  <div className="mt-1 text-lg font-medium">{result.cost.total}</div>
                </div>
              </div>
              {state.sim.selected.length > 0 && (
                <p className="mt-2 text-sm text-foreground-muted">
                  基础{base.summary[0]} {base.summary[1]}{result.attack > 0 && ` · 科技攻击力 +${percent(result.attack)}`}
                  {result.health !== null && result.health !== base.health &&
                    ` · ${profile.hpSource ? "配置耐久" : "耐久"} ${formatStat(result.health)}`}
                </p>
              )}
            </div>
            <div className="space-y-3">
              <TrapScenario model={profile.model} result={result} value={input} onChange={setInput} />
              <TrapFormula result={result} note={profile.note} />
              <div className="flex flex-wrap items-center gap-3 border-t border-line-subtle pt-3">
                <button type="button" disabled={full}
                  className={`${action} ${same ? active : idle}`}
                  onClick={() => same ? remove(trap.slug) : save({ slug: trap.slug, input, level })}>
                  {full ? "已选满 4 个陷阱" : same ? "移出对比" : choice ? "更新对比条件" : "加入对比"}
                </button>
                {choices.size > 0 && <Link href="/tower-defense/compare#selected"
                  className="text-sm text-accent-prose hover:underline focus-visible:underline">查看对比（{choices.size}/4）→</Link>}
              </div>
            </div>
          </section>

          <section className="min-w-0" aria-labelledby="trap-levels">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="trap-levels" className="text-lg font-semibold text-foreground-strong">等级数据</h2>
              <span className="text-xs text-foreground-muted">基础属性 · 未计科技</span>
            </div>
            <div className="overflow-x-auto rounded-card border border-line">
              <table className="w-full whitespace-nowrap text-center text-sm tabular-nums @max-[375px]:text-xs">
                <thead className="bg-surface-3">
                  <tr>
                    <th scope="col" className="sticky left-0 bg-surface-3 px-2 py-3 text-left font-medium text-foreground-secondary sm:px-3">属性</th>
                    {TRAP_LEVELS.map(n => (
                      <th scope="col" key={n} className="p-0">
                        <button type="button" aria-pressed={n === level} onClick={() => setLevel(n)}
                          className={`min-h-11 w-full px-2 font-medium hover:bg-surface-hover focus-visible:underline focus-visible:outline-none sm:px-3 ${n === level ? "bg-surface-active text-accent" : "text-foreground-secondary"}`}>
                          {n} 级
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle bg-surface-2">
                  {columns[0].map(([label], index) => (
                    <tr key={label}>
                      <th scope="row" className="sticky left-0 bg-surface-2 px-2 py-2.5 text-left font-normal text-foreground-muted @max-[375px]:max-w-18 @max-[375px]:whitespace-normal sm:px-3">{label}</th>
                      {columns.map((column, i) => (
                        <td key={i} className={`px-1.5 py-2.5 @max-[375px]:px-1 sm:px-2.5 ${level === i + 1 ? "bg-surface-active/60 font-medium text-foreground-strong" : "text-foreground-secondary"}`}>
                          {column[index][1]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs leading-5 text-foreground-muted">
              按测评记录和技能配置整理。DPS 为指定条件下的推算，改动试算条件不会改写基础表。
              {profile.hpSource && "配置耐久取自等级表，能否被敌人选中或受伤需另行确认。"}
            </p>
          </section>
        </div>
      )}
    </>
  );
}
