"use client";

import Link from "next/link";
import { useState } from "react";
import { TrapImage } from "@/components/TrapCard";
import { formatStat, percent, seconds, simulateTrap, TRAP_LEVELS, type TrapInput, type TrapLevel } from "@/lib/trap-combat";
import type { TrapProfile } from "@/lib/trap-schema";
import type { TechTree } from "@/lib/trap-tech";
import type { Trap } from "@/types";
import { action, active, idle, LevelPicker, TechControls, useTechPlan, useTrapChoices } from "./TrapControls";
import { TrapFormula, TrapScenario } from "./TrapScenario";

const basisLabels: Record<TrapProfile["basis"], string> = {
  持续命中: "持续输出估算",
  整轮折算: "按单轮周期估算",
  条件触发: "按触发频率估算",
  攻击期间: "攻击期内估算",
  单次事件: "单次触发",
  辅助: "辅助效果",
};

function TrapEvidence({ profile }: { profile: TrapProfile }) {
  const { source, model } = profile;
  const rows = [
    ["陷阱编号", `${profile.tower} · ${source.param}`],
    ["生成配置", source.preset],
    ["单位蓝图", source.actor],
    ["属性 ID", String(source.npc)],
    ["等级配置表", source.towerKey],
    ["技能与弹体", source.skills],
    ...source.settlements.map(row => [
      row.td ? "塔防伤害公式" : "通用伤害公式",
      `${row.row} · 攻击力 × ${row.scale}${row.base ? ` + ${row.base}` : ""}`,
    ]),
    ["附带状态", source.buffs.length ? source.buffs : null],
    ["属性加成", source.modifiers.length ? source.modifiers : null],
    ["攻击动画", source.montage],
    ["伤害曲线", source.curve],
    ["曲线采样点", model.kind === "ray" ? model.curve.map(([t, v]) => `${t} 秒 → ${v}`) : null],
    ["判定间隔", source.triggerInterval ? seconds(source.triggerInterval) : null],
    ["判定区域尺寸", source.skillHalfSize?.join(" × ")],
    ["球形作用半径", source.radius ? String(source.radius) : null],
    ["配置作用范围", source.levelRange],
    ["判定盒尺寸", source.box && `${source.boxName} · ${source.box.join(" × ")}`],
    ["范围效果 ID", source.areaId],
    ["爆炸半径", source.blastRadius],
    ["多落点偏移", source.offsets?.join(" / ")],
  ];
  return (
    <details className="mt-3 rounded-card border border-line bg-surface-2 text-sm">
      <summary className="cursor-pointer px-3 py-3 font-medium text-foreground-secondary hover:text-foreground focus-visible:underline">
        数据来源与原始参数
      </summary>
      <dl className="divide-y divide-line-subtle px-3 text-xs leading-5">
        {rows.map(([label, value], index) => value != null && (
          <div key={index} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-2 py-2">
            <dt className="text-foreground-muted">{label}</dt>
            <dd className="min-w-0 tabular-nums text-foreground-secondary [overflow-wrap:anywhere]">
              {Array.isArray(value) ? (
                <span className="flex flex-wrap gap-x-3 gap-y-1">
                  {value.map((text, i) => <span key={i} className="max-w-full">{text}</span>)}
                </span>
              ) : value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="px-3 pb-3 text-xs leading-5 text-foreground-muted">
        以上为游戏内原始配置参数。部分范围数值沿用游戏坐标单位，与实际索敌或命中范围可能略有差异。
      </p>
    </details>
  );
}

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
    ...(profile?.source.blastRadius ? [["爆炸半径", `${profile.source.blastRadius} 单位`]] : []),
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
                  <div className="text-sm text-foreground-secondary">{result.summary[0]} · {basisLabels[profile.basis]}</div>
                  <div className="mt-1 text-3xl font-bold text-accent">{result.summary[1]}</div>
                </div>
                {result.damage !== null && result.dps !== null && <div>
                  <div className="text-xs text-foreground-muted">{result.unit}</div>
                  <div className="mt-1 text-lg font-medium">{formatStat(result.damage)}</div>
                </div>}
                {result.period !== null && <div>
                  <div className="text-xs text-foreground-muted">攻击间隔</div>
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
                  {result.health !== base.health && ` · 耐久度 ${formatStat(result.health)}`}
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
                          {n} 级{profile.source.levelConflict?.level === n && " *"}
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
              以上为未加科技时的基础面板，调整左侧试算条件不影响此表。部分陷阱虽然有耐久度数值，但不会被敌人主动攻击。
            </p>
            {profile.source.levelConflict && (
              <p className="mt-1 text-xs leading-5 text-accent">
                * {profile.source.levelConflict.level} 级数值存在版本配置差异，当前按升级路径估算，实战表现待复核。
              </p>
            )}
            <TrapEvidence profile={profile} />
          </section>
        </div>
      )}
    </>
  );
}
