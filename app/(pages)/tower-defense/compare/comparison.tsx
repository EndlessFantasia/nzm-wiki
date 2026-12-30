"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import { TRAP_POSITIONS } from "@/constants/common";
import { TrapImage } from "@/components/TrapCard";
import { action, idle, active, LevelPicker, TechControls, useTechPlan, useTrapChoices } from "@/components/traps/TrapControls";
import { TrapFormula, TrapScenario } from "@/components/traps/TrapScenario";
import { setSiteNavigationHash, subscribeSiteNavigation } from "@/lib/site-navigation";
import { formatStat, percent, seconds, simulateTrap, type Simulation, type TrapLevel, type TrapInput } from "@/lib/trap-combat";
import type { TechTree } from "@/lib/trap-tech";
import type { Trap } from "@/types";

const sorts = { dps: "对单 DPS", efficiency: "每千金币 DPS", price: "累计金币", damage: "单轮伤害" };
type Sort = keyof typeof sorts;
const detail = (t: Trap) => `/traps/${encodeURIComponent(t.slug)}`;
const stat = (n?: number | null) => n == null ? "—" : formatStat(n);

function score(trap: Trap, level: TrapLevel, sim: Simulation, input: TrapInput = {}) {
  const base = simulateTrap(trap, level, { ...sim, selected: [] }, input);
  const result = simulateTrap(trap, level, sim, input);
  const dps = result?.dps ?? null;
  const price = result?.cost.total ?? null;
  return { trap, level, input, base, result, dps, price, damage: result?.damage ?? null,
    efficiency: dps !== null && price ? dps * 1000 / price : null };
}

type Setup = { level: TrapLevel; input: TrapInput };

function ComparisonCard({ row, onChange, remove }: {
  row: ReturnType<typeof score>; onChange: (next: Setup) => void; remove: () => void;
}) {
  const { trap, level, input, result, base, efficiency } = row;
  if (!result || !base || !trap.profile) return null;
  const stats = [
    ["基础" + base.summary[0], base.summary[1]],
    [result.summary[0], result.summary[1]],
    ["攻击力加成", "+" + percent(result.attack)],
    [result.unit, stat(result.damage)],
    ["折算间隔", result.period ? seconds(result.period) : "—"],
    ["每千金币 DPS", stat(efficiency)],
    ["累计金币", result.cost.total],
  ];
  return (
    <section id={`tower-${trap.profile.tower}`}
      className="min-w-0 scroll-mt-36 space-y-3 rounded-panel border border-line bg-surface-2 p-4" aria-label={trap.title + "对比"}>
      <div className="flex items-center gap-2">
        <TrapImage name={trap.title} className="size-12" />
        <h2 className="mr-auto font-semibold"><Link className="hover:underline" href={detail(trap)}>{trap.title}</Link></h2>
        <button type="button" aria-label={`移除${trap.title}`} onClick={remove}
          className="min-h-10 text-sm text-foreground-muted hover:text-foreground focus-visible:underline">移除</button>
      </div>
      <LevelPicker level={level} onChange={next => onChange({ level: next, input })} />
      <dl className="divide-y divide-line-subtle text-sm">
        {stats.map(([label, value], i) => <div key={i} className="flex justify-between gap-2 py-1.5">
          <dt className="text-foreground-muted">{label}</dt>
          <dd className={`tabular-nums ${i === 1 ? "font-semibold text-accent" : "text-foreground"}`}>{value}</dd>
        </div>)}
      </dl>
      <TrapScenario model={trap.profile.model} result={result} value={input} onChange={next => onChange({ level, input: next })} />
      <TrapFormula result={result} note={trap.profile.note} />
    </section>
  );
}

export default function TrapComparison({ traps, tree }: { traps: Trap[]; tree: TechTree }) {
  const state = useTechPlan(tree);
  const [level, setLevel] = useState<TrapLevel>(4);
  const [position, setPosition] = useState("全部");
  const [sort, setSort] = useState<Sort>("dps");
  const open = useSyncExternalStore(subscribeSiteNavigation,
    () => /^#(?:selected|tower-\d+)$/.test(window.location.hash), () => false);
  const resultsStart = useRef<HTMLDivElement>(null);
  const { choices, save, remove, changeLevel, clear } = useTrapChoices(tree.season);
  const picked = [...choices.values()].flatMap(({ slug, level, input }) => {
    const trap = traps.find(t => t.slug === slug);
    return trap?.profile ? [score(trap, level, state.sim, input)] : [];
  });
  const comparing = open && picked.length > 0;
  const rows = comparing ? [] : traps.filter(t => position === "全部" || t.position === position)
    .map(t => score(t, level, state.sim))
    .sort((a, b) => {
      const x = a[sort], y = b[sort];
      if (x === null || y === null) return Number(x === null) - Number(y === null);
      return sort === "price" ? x - y : y - x;
    });
  const maxRate = Math.max(1, ...rows.map(row => row.dps ?? 0));
  const damageClass = sort === "damage" ? "px-2" : "hidden px-3 @min-[790px]:table-cell";
  const efficiencyClass = sort === "efficiency" ? "px-2" : "hidden px-3 @min-[480px]:table-cell";
  const priceClass = sort === "damage" ? "hidden px-3 @min-[790px]:table-cell"
    : sort === "efficiency" ? "hidden px-3 @min-[480px]:table-cell" : "px-2 sm:px-4";
  function showComparison(next: boolean) {
    setSiteNavigationHash(next ? "#selected" : "#list");
    requestAnimationFrame(() => resultsStart.current?.scrollIntoView({ block: "start", behavior: "instant" }));
  }
  function toggle(slug: string) {
    if (choices.has(slug)) {
      remove(slug);
      if (picked.length === 1 && comparing) showComparison(false);
    } else save({ slug, level, input: {} });
  }
  return (
    <div className="@container">
      <div className="space-y-3 rounded-panel border border-line bg-surface-2 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <TechControls state={state} />
          {!comparing && <LevelPicker level={level} onChange={next => { setLevel(next); changeLevel(next); }} />}
        </div>
        {!comparing && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="摆放位置">
            {["全部", ...TRAP_POSITIONS].map(p => <button type="button" key={p} aria-pressed={position === p}
              className={`${action} max-sm:px-2 ${position === p ? active : idle}`} onClick={() => setPosition(p)}>{p}</button>)}
          </div>
          <label className="flex items-center gap-2 text-sm text-foreground-muted">排序
            <select className={`${action} ${idle}`} value={sort} onChange={e => setSort(e.target.value as Sort)}>
              {Object.entries(sorts).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div>}
        <p className="text-xs leading-5 text-foreground-muted">
          按正式服配置估算，每千金币 DPS 按累计花费折算。天启和死亡光线的单束 DPS 需填入实测间隔和倍率。天网默认计单台射线，激光箭和火焰炮台默认只计一次直伤。
          {state.sim.selected.length > 0 && "科技按同类攻击力增幅相加，不计其他词缀、抗性和目标减伤。"}
        </p>
      </div>

      <div ref={resultsStart} className="scroll-mt-(--site-header-height)" />
      <div className="sticky top-(--site-header-height) z-10 flex flex-wrap items-center justify-between gap-2 bg-canvas py-3">
        <span className="text-sm text-foreground-secondary" aria-live="polite">
          {picked.length ? `已选 ${picked.length} / 4` : "最多选 4 台，分别调整条件"}
        </span>
        <div className="flex items-center gap-2">
          {picked.length > 0 && <button type="button" onClick={() => { clear(); showComparison(false); }}
            className="min-h-10 px-2 text-sm text-foreground-muted hover:text-foreground focus-visible:underline">清空</button>}
          <button type="button" disabled={!picked.length} onClick={() => showComparison(!comparing)}
            className={`${action} ${picked.length ? active : idle}`}>{comparing ? "返回全部" : "单独对比"}</button>
        </div>
      </div>
      {comparing && <>
        {picked.length > 1 && <div className="mb-3 overflow-x-auto rounded-card border border-line @min-[900px]:hidden">
          <table className="w-full text-right text-xs tabular-nums sm:text-sm" aria-label="所选陷阱概览">
            <thead className="bg-surface-3 text-foreground-secondary">
              <tr>
                <th scope="col" className="p-2 text-left font-medium">陷阱</th>
                <th scope="col" className="p-1 font-medium">等级</th>
                <th scope="col" className="p-1 font-medium">对单 DPS</th>
                <th scope="col" className="p-1 font-medium">千金 DPS</th>
                <th scope="col" className="p-2 font-medium">金币</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-subtle bg-surface-2">
              {picked.map(row => <tr key={row.trap.slug}>
                <th scope="row" className="text-left font-medium">
                  <a href={`#tower-${row.trap.profile!.tower}`} className="block px-2 py-3 text-accent-prose hover:underline">
                    {row.trap.title}{row.result?.warning && " *"}
                  </a>
                </th>
                <td className="p-1">{row.level}</td>
                <td className="p-1 text-accent">{stat(row.dps)}</td>
                <td className="p-1">{stat(row.efficiency)}</td>
                <td className="p-2">{row.price}</td>
              </tr>)}
            </tbody>
          </table>
        </div>}
        <div className={`grid items-start gap-3 @min-[580px]:grid-cols-2 ${picked.length === 3 ? "@min-[900px]:grid-cols-3" : picked.length === 4 ? "@min-[1150px]:grid-cols-4" : ""}`}>
          {picked.map(row => <ComparisonCard key={row.trap.slug} row={row}
            onChange={next => save({ slug: row.trap.slug, ...next })}
            remove={() => toggle(row.trap.slug)} />)}
        </div>
      </>}

      {!comparing && <div className="overflow-x-auto rounded-card border border-line">
        <table className="w-full whitespace-nowrap text-right text-sm tabular-nums @max-[350px]:text-xs">
          <thead className="bg-surface-3 text-foreground-secondary">
            <tr>
              <th scope="col" className="px-1 py-3 text-center text-xs font-normal">选择</th>
              <th scope="col" className="px-2 text-left font-medium">陷阱</th>
              <th scope="col" aria-sort={sort === "damage" ? "descending" : undefined} className={`${damageClass} font-medium`}>单轮伤害</th>
              <th scope="col" className="hidden px-3 font-medium @min-[790px]:table-cell">间隔</th>
              <th scope="col" className="hidden px-3 font-medium @min-[610px]:table-cell">基础 DPS</th>
              <th scope="col" aria-sort={sort === "dps" ? "descending" : undefined} className="px-2 font-medium">对单 DPS</th>
              <th scope="col" aria-sort={sort === "efficiency" ? "descending" : undefined} className={`${efficiencyClass} font-medium`}>
                <span className="@max-[480px]:hidden">每千金币 DPS</span><span className="@min-[480px]:hidden">千金 DPS</span>
              </th>
              <th scope="col" aria-sort={sort === "price" ? "ascending" : undefined} className={`${priceClass} font-medium`}>累计金币</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-subtle bg-surface-2">
            {rows.map(({ trap, base, result, price, dps, efficiency }) => {
              const chosen = choices.has(trap.slug);
              return <tr key={trap.slug} className={chosen ? "bg-surface-active" : "hover:bg-surface-hover"}>
                <td className="text-center">
                  <label className="inline-flex min-h-11 w-10 cursor-pointer items-center justify-center">
                    <input type="checkbox" className="size-4 accent-accent" aria-label={`对比${trap.title}`}
                      disabled={!result || (!chosen && picked.length >= 4)} checked={chosen} onChange={() => toggle(trap.slug)} />
                  </label>
                </td>
                <th scope="row" className="py-2 pl-1 pr-2 text-left font-medium">
                  <Link href={detail(trap)} className="group flex items-center gap-3 focus-visible:underline">
                    <TrapImage name={trap.title} className="hidden size-12 @min-[480px]:block" />
                    <span className="group-hover:underline">
                      {trap.title}
                      <span className="mt-0.5 block text-xs font-normal text-foreground-muted">
                        {result?.warning ? <span className="text-accent">等级键冲突</span> : <>
                          <span className="hidden @min-[480px]:inline">{trap.position} · </span>{trap.profile?.basis ?? trap.tag}
                        </>}
                      </span>
                    </span>
                  </Link>
                </th>
                <td className={damageClass}>{stat(result?.damage)}</td>
                <td className="hidden px-3 text-foreground-secondary @min-[790px]:table-cell">{result?.period ? seconds(result.period) : "—"}</td>
                <td className="hidden px-3 text-foreground-secondary @min-[610px]:table-cell">{stat(base?.dps)}</td>
                <td className="px-2 font-medium text-accent">
                  {dps !== null ? <div className="relative py-1">
                    {formatStat(dps)}
                    <div aria-hidden className="absolute bottom-0 right-0 h-0.5 bg-accent/60" style={{ width: `${100 * dps / maxRate}%` }} />
                  </div> : <span className="text-xs text-foreground-muted">{trap.profile?.model.kind === "copy" ? "需填武器" : "—"}</span>}
                </td>
                <td className={efficiencyClass}>{stat(efficiency)}</td>
                <td className={priceClass}>{price ?? "—"}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>}
      <p className="mt-3 text-xs leading-5 text-foreground-muted">
        “—”表示缺少周期或不适用。诱捕只计算摧毁爆炸，修理站和减速没有伤害输出。智能枪塔需在单独对比中填写主武器数据。
      </p>
    </div>
  );
}
