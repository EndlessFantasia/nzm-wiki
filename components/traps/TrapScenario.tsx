"use client";

import type { TrapProfile } from "@/lib/trap-schema";
import { formatStat, validMeasurement, type TrapInput, type TrapResult } from "@/lib/trap-combat";

type InputProps = {
  model: TrapProfile["model"];
  result: TrapResult;
  value: TrapInput;
  onChange: (next: TrapInput) => void;
};
const field = "mt-1 min-h-10 w-full min-w-0 rounded-control border border-line bg-surface-inset px-2 text-sm tabular-nums text-foreground hover:border-line-strong focus-visible:border-line-active focus-visible:outline-none invalid:border-red-400";

export function TrapScenario({ model, result, value, onChange }: InputProps) {
  const set = (patch: TrapInput) => onChange({ ...value, ...patch });
  function numeric(label: string, key: "interval" | "shot" | "magazine" | "rpm" | "hits", placeholder: string) {
    const integer = key === "magazine" || key === "hits";
    const n = value[key];
    const invalid = n !== undefined && (!validMeasurement(n) || (integer && !Number.isInteger(n)));
    return (
      <label className="block min-w-0 text-xs text-foreground-muted">
        {label}
        <input type="number" min={integer ? 1 : 0.01} step={integer ? 1 : "any"} aria-invalid={invalid}
          max={1e8} placeholder={placeholder} className={field} inputMode={integer ? "numeric" : "decimal"}
          value={n ?? ""} onChange={e => set({ [key]: e.target.value === "" ? undefined : e.target.valueAsNumber })} />
        {invalid && <span className="mt-1 block text-accent">
          {integer ? "请输入正整数" : "请输入不小于 0.01 的数值"}，上限 1 亿。此输入未计入试算。
        </span>}
      </label>
    );
  }
  function count(label: string, key: "hits" | "beams" | "ticks" | "links" | "layers", min: number, max: number, initial = max) {
    return (
      <label className="block min-w-0 text-xs text-foreground-muted">
        {label}
        <select value={Math.min(value[key] ?? initial, max)} className={field}
          onChange={e => set({ [key]: Number(e.target.value) })}>
          {Array.from({ length: max - min + 1 }, (_, i) => <option key={i} value={min + i}>{min + i}</option>)}
        </select>
      </label>
    );
  }
  const editable = ("interval" in model && model.kind !== "missiles") || model.kind === "scan" || model.kind === "burn";
  const hasChanges = Object.values(value).some(v => v !== undefined);
  if (!editable && model.kind !== "copy" && model.kind !== "missiles") return null;
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] items-end gap-2">
        {model.kind === "copy" && <>
          {numeric("武器单发伤害", "shot", "未加成")}
          {numeric("射速（发 / 分）", "rpm", "填入射速")}
          {numeric("弹匣容量（发）", "magazine", "填入容量")}
        </>}
        {result.extended && "hits" in model && model.hits && numeric("实测命中段数", "hits", `默认 ${model.hits}`)}
        {model.kind === "shot" && model.hits && !result.extended && count("单轮命中数", "hits", 1, model.hits)}
        {model.kind === "missiles" && count("每轮导弹命中数", "hits", 0, model.count)}
        {model.kind === "burn" && <>
          {!result.extended && count("喷火命中数", "hits", 1, model.hits)}
          {count("灼烧次数", "ticks", 0, model.ticks)}
        </>}
        {model.kind === "scan" && <>
          {count("命中束数", "beams", 1, model.beams)}
          {count("每束命中数", "hits", 1, model.hits)}
        </>}
        {model.kind === "chain" && count("相邻连接数", "links", 0, model.links, 0)}
        {model.kind === "poison" && <>
          <label className="min-w-0 text-xs text-foreground-muted">
            目标状态
            <select value={Number(!!value.poisoned)} className={field}
              onChange={e => set({ poisoned: e.target.value === "1" })}>
              <option value="0">首次命中</option>
              <option value="1">带毒重击</option>
            </select>
          </label>
          {count("每层毒伤次数", "ticks", 0, model.ticks)}
          {value.poisoned && result.layerLimit > 1 && count("实际毒伤层数", "layers", 1, result.layerLimit, 1)}
        </>}
        {model.kind === "mine" && (
          <label className="min-w-0 text-xs text-foreground-muted">
            供雷条件
            <select value={Number(!!value.sustained)} className={field}
              onChange={e => set({ sustained: e.target.value === "1" })}>
              <option value="0">有雷可用</option>
              <option value="1">独立并行恢复</option>
            </select>
          </label>
        )}
        {model.kind === "network" && (
          <label className="min-w-0 text-xs text-foreground-muted">
            联动方式
            <select value={value.group ?? 1} className={field}
              onChange={e => set({ group: Number(e.target.value) as 1 | 2 | 4 })}>
              <option value="1">单台射线</option>
              <option value="2">两台 · 小球</option>
              <option value="4">四台 · 大球</option>
            </select>
          </label>
        )}
        {editable && numeric(model.kind === "network" ? "射线间隔（秒）" : model.kind === "mine" ? "发射间隔（秒）" : "实测间隔（秒）",
          "interval", model.kind === "mine" ? `默认 ${model.interval}` : result.period ? `默认 ${formatStat(result.period)}` : "未记录")}
      </div>
      {model.kind === "poison" && result.layerLimit > 1 && !value.poisoned &&
        <p className="text-xs leading-5 text-foreground-muted">首次命中从一层开始。选择「带毒重击」后可调整实际层数。</p>}
      {hasChanges && (
        <button type="button" onClick={() => onChange({})}
          className="min-h-8 text-xs text-accent-prose hover:underline focus-visible:underline">恢复默认条件</button>
      )}
    </div>
  );
}

export function TrapFormula({ result, note }: { result: TrapResult; note: string }) {
  const bonuses = new Map<string, number>();
  for (const node of result.applied) bonuses.set(node.name, (bonuses.get(node.name) ?? 0) + 1);
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      <p className="break-words font-medium tabular-nums text-foreground" aria-live="polite">
        {result.formula}{result.dps !== null && <> ≈ <strong className="text-accent">{formatStat(result.dps)} DPS</strong></>}
      </p>
      {result.extra.length > 0 && <dl className="flex flex-wrap gap-x-5 gap-y-1">
        {result.extra.map(([label, value]) => (
          <div key={label} className="flex gap-2">
            <dt className="text-foreground-muted">{label}</dt>
            <dd className="tabular-nums text-foreground">{value}</dd>
          </div>
        ))}
      </dl>}
      {bonuses.size > 0 && (
        <p className="text-foreground-secondary">相关科技 · {[...bonuses].map(([name, n]) => n > 1 ? `${name} × ${n}` : name).join("、")}</p>
      )}
      {result.duration > 0 && <p className="text-accent">攻击持续时间比例 +{formatStat(result.duration * 100)}%。未自动增加命中次数或改变周期。
        {result.extended && "可填入实测命中段数和间隔。"}
      </p>}
      <p className="text-foreground-muted">{note}</p>
    </div>
  );
}
