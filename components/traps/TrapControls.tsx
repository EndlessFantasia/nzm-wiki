"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { TRAP_LEVELS, type TrapInput, type TrapLevel } from "@/lib/trap-combat";
import { restoreTech, type TechConditions, type TechTree } from "@/lib/trap-tech";

const change = "nzm:td-change";
const fallback = new Map<string, string>();

function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(change, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(change, refresh);
  };
}

function useTowerValue(key: string, storage: "localStorage" | "sessionStorage") {
  function read() {
    if (fallback.has(key)) return fallback.get(key)!;
    try { return window[storage].getItem(key) ?? ""; }
    catch { return ""; }
  }
  const value = useSyncExternalStore(subscribe, read, () => "");
  function write(data: unknown) {
    const next = JSON.stringify(data);
    try { window[storage].setItem(key, next); fallback.delete(key); }
    catch { fallback.set(key, next); }
    window.dispatchEvent(new Event(change));
  }
  return [value, write] as const;
}

const modes = { normal: "普通塔防", custom: "我的科技", max: "满科技" };
type Mode = keyof typeof modes;
type SavedPlan = TechConditions & { mode: Mode; ids: number[] };

function load(tree: TechTree, value: string): SavedPlan {
  let data: Partial<SavedPlan> = {};
  try { data = JSON.parse(value) ?? {}; } catch { /* New or damaged save. */ }
  return {
    ids: [...restoreTech(tree, data.ids)],
    mode: data.mode === "max" || data.mode === "custom" ? data.mode : "normal",
    debuffed: data.debuffed === true, reverse: data.reverse === true, firstUpgrades: data.firstUpgrades === true,
  };
}

export function useTechPlan(tree: TechTree) {
  const [value, write] = useTowerValue("nzm:td-technology:" + tree.season, "localStorage");
  const plan = useMemo(() => load(tree, value), [tree, value]);
  const learned = new Set(plan.ids);
  const selected = tree.nodes.filter(n => plan.mode === "max" || (plan.mode === "custom" && learned.has(n.id)));
  function update(patch: Partial<SavedPlan>) {
    write({ ...plan, ...patch });
  }
  return { plan, learned, update, sim: { upgrades: tree.upgrades, selected, conditions: plan } };
}

type Choice = { slug: string; level: TrapLevel; input: TrapInput };

// Preserve each scenario while looking up another trap in the same tab.
export function useTrapChoices(season: number) {
  const [value, write] = useTowerValue("nzm:td-compare:" + season, "sessionStorage");
  const choices = useMemo(() => {
    const saved = new Map<string, Choice>();
    try {
      const data = JSON.parse(value);
      if (Array.isArray(data)) for (const row of data) {
        if (typeof row?.slug !== "string" || !TRAP_LEVELS.includes(row.level)
          || !row.input || typeof row.input !== "object") continue;
        saved.set(row.slug, row);
        if (saved.size === 4) break;
      }
    } catch { /* No saved comparison. */ }
    return saved;
  }, [value]);
  function save(row: Choice) {
    if (!choices.has(row.slug) && choices.size >= 4) return;
    write([...new Map(choices).set(row.slug, row).values()]);
  }
  function remove(slug: string) {
    write([...choices.values()].filter(row => row.slug !== slug));
  }
  function changeLevel(level: TrapLevel) {
    write([...choices.values()].map(row => ({ ...row, level })));
  }
  return { choices, save, remove, changeLevel, clear: () => write([]) };
}

export const action = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-control border px-3 py-2 text-sm font-medium transition-colors focus-visible:underline focus-visible:underline-offset-4 focus-visible:outline-none disabled:cursor-not-allowed disabled:text-foreground-faint";
export const idle = "border-line bg-surface-3 text-foreground-secondary hover:border-line-strong hover:bg-surface-hover hover:text-foreground-strong";
export const active = "border-line-active bg-surface-active text-accent";

export function LevelPicker({ level, onChange }: { level: TrapLevel; onChange: (next: TrapLevel) => void }) {
  return (
    <div role="group" aria-label="选择陷阱等级" className="grid grid-cols-4 gap-1.5">
      {TRAP_LEVELS.map(n => (
        <button key={n} type="button" aria-pressed={level === n} onClick={() => onChange(n)}
          className={`${action} min-w-12 whitespace-nowrap ${level === n ? active : idle}`}>
          {n} 级
        </button>
      ))}
    </div>
  );
}

export function TechControls({ state }: { state: ReturnType<typeof useTechPlan> }) {
  const { plan, update, sim: { selected } } = state;
  const conditional = selected.some(n => n.effect === "conditional");
  const saving = selected.some(n => n.effect === "upgrade");
  const checkbox = (id: keyof TechConditions, text: string) => (
    <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm text-foreground-secondary">
      <input type="checkbox" checked={!!plan[id]} onChange={e => update({ [id]: e.target.checked })} />
      {text}
    </label>
  );
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="科技方案" className="grid grid-cols-3 gap-1.5">
          {(Object.keys(modes) as Mode[]).map(mode => (
            <button key={mode} type="button" aria-pressed={plan.mode === mode} onClick={() => update({ mode })}
              className={`${action} whitespace-nowrap max-sm:px-2 ${plan.mode === mode ? active : idle}`}>
              {modes[mode]}
            </button>
          ))}
        </div>
        <Link href="/tower-defense/tech" className="inline-flex min-h-9 items-center text-sm text-accent-prose hover:underline focus-visible:underline">
          {plan.ids.length ? `编辑加点（${plan.ids.length}）` : "挑战科技树"} →
        </Link>
      </div>
      {plan.mode === "custom" && !selected.length && (
        <p className="mt-2 text-sm text-foreground-muted">还没有点亮科技。前往科技树加点后，这里会自动套用。</p>
      )}
      {(conditional || saving) && (
        <div className="mt-2 flex flex-wrap gap-x-5">
          {conditional && checkbox("debuffed", "目标处于异常状态")}
          {conditional && plan.debuffed && checkbox("reverse", "携带「逆行」词缀（改为单格生效）")}
          {saving && checkbox("firstUpgrades", "计入前 2 次升级打折")}
        </div>
      )}
      {conditional && plan.debuffed && (
        <p className="mt-1 text-xs leading-5 text-foreground-muted">
          目标带有灼烧、减速、吹风、中毒或被履带推动时生效，同类增幅不叠加。勾选「逆行」仅用于切换该科技生效的陷阱格数。
        </p>
      )}
      {saving && plan.firstUpgrades && (
        <p className="mt-1 text-xs leading-5 text-foreground-muted">
          每局仅前 2 次升级享受折扣，多台陷阱同时对比时请勿重复累加节省的金币。
        </p>
      )}
    </div>
  );
}
