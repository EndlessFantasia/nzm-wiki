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
  function numeric(label: string, key: "interval" | "shot" | "magazine" | "rpm" | "hits" | "reload" | "multiplier", placeholder: string) {
    const integer = key === "magazine" || key === "hits";
    const n = value[key];
    const min = integer ? 1 : key === "reload" ? 0 : 0.01;
    const invalid = n !== undefined && !(key === "reload" && n === 0) && (!validMeasurement(n) || (integer && !Number.isInteger(n)));
    return (
      <label className="block min-w-0 text-xs text-foreground-muted">
        {label}
        <input type="number" min={min} step={integer ? 1 : "any"} aria-invalid={invalid}
          max={1e8} placeholder={placeholder} className={field} inputMode={integer ? "numeric" : "decimal"}
          value={n ?? ""} onChange={e => set({ [key]: e.target.value === "" ? undefined : e.target.valueAsNumber })} />
        {invalid && <span className="mt-1 block text-accent">
          {integer ? "请输入正整数" : `请输入不小于 ${min} 的数值`}，上限 1 亿。此输入未计入试算。
        </span>}
      </label>
    );
  }
  function count(label: string, key: "hits" | "beams" | "ticks" | "links" | "layers", min: number, max: number, initial = max) {
    const selected = value[key];
    const valid = selected !== undefined && Number.isInteger(selected) && selected >= min && selected <= max;
    return (
      <label className="block min-w-0 text-xs text-foreground-muted">
        {label}
        <select value={valid ? selected : key === "ticks" ? "" : initial} className={field}
          onChange={e => set({ [key]: e.target.value === "" ? undefined : Number(e.target.value) })}>
          {key === "ticks" && <option value="">自动 · {formatStat(result.defaultTicks)}</option>}
          {Array.from({ length: max - min + 1 }, (_, i) => <option key={i} value={min + i}>{min + i}</option>)}
        </select>
      </label>
    );
  }
  const hasChanges = Object.values(value).some(v => v !== undefined);
  if (model.kind === "decoy" || model.kind === "slow") return null;
  const intervalLabel = model.kind === "network" ? "射线间隔" : model.kind === "mine" ? "发射间隔"
    : model.kind === "ray" ? "单束间隔" : "实测周期";
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] items-end gap-2">
        {model.kind === "copy" && <>
          {numeric("武器单发伤害", "shot", "未加成")}
          {numeric("射速（发 / 分）", "rpm", "填入射速")}
          {numeric("弹匣容量（发）", "magazine", "填入容量")}
          {numeric("停火时间（秒）", "reload", `默认 ${model.reload}`)}
        </>}
        {model.kind === "repair" && numeric("实测维修间隔（秒）", "interval", "填入后计算每秒维修")}
        {result.timing && (
          <label className="min-w-0 text-xs text-foreground-muted">
            冷却起算点
            <select value={result.timing} className={field}
              onChange={e => set({ timing: e.target.value as TrapInput["timing"], interval: undefined })}>
              <option value="start">动作开始</option>
              <option value="notify">攻击通知</option>
              <option value="end">动作结束</option>
            </select>
          </label>
        )}
        {model.kind === "shot" && result.maxHits > 1 && (result.extended
          ? numeric("实测命中段数", "hits", `默认 ${result.defaultHits}`)
          : count("单轮命中数", "hits", 1, result.maxHits, result.defaultHits))}
        {model.kind === "missiles" && count("每轮导弹命中数", "hits", 0, model.count)}
        {model.kind === "burn" && <>
          {model.spacing && !result.extended
            ? count("喷火命中数", "hits", 1, result.maxHits)
            : numeric("喷火命中数", "hits", `默认 ${result.defaultHits}`)}
          {count("灼烧次数", "ticks", 0, result.maxTicks)}
        </>}
        {model.kind === "scan" && <>
          <label className="min-w-0 text-xs text-foreground-muted">
            扫描方向
            <select value={value.scan ?? "both"} className={field}
              onChange={e => set({ scan: e.target.value as TrapInput["scan"], interval: undefined, hits: undefined })}>
              <option value="both">一次往返</option>
              <option value="forward">去程</option>
              <option value="back">回程</option>
            </select>
          </label>
          {count("命中束数", "beams", 1, model.beams)}
          {count("每束命中数", "hits", 1, result.maxHits)}
        </>}
        {model.kind === "chain" && count("相邻连接数", "links", 0, model.bonuses.length, 0)}
        {model.kind === "poison" && <>
          <label className="min-w-0 text-xs text-foreground-muted">
            计入伤害
            <select value={Number(!!value.poisoned)} className={field}
              onChange={e => set({ poisoned: e.target.value === "1" })}>
              <option value="0">直伤和毒伤</option>
              <option value="1">只算毒伤</option>
            </select>
          </label>
          {count("每层毒伤次数", "ticks", 0, result.maxTicks)}
          {result.layerLimit > 1 && count("实际毒伤层数", "layers", 1, result.layerLimit, 1)}
        </>}
        {model.kind === "mine" && (
          <label className="min-w-0 text-xs text-foreground-muted">
            供雷条件
            <select value={value.serial ? "serial" : value.sustained ? "parallel" : "ready"} className={field}
              onChange={e => set({ sustained: e.target.value === "parallel", serial: e.target.value === "serial" })}>
              <option value="ready">有雷可用</option>
              <option value="parallel">独立并行恢复</option>
              <option value="serial">依次恢复</option>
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
        {(model.kind === "network" || model.kind === "ray") && numeric("射线伤害倍率", "multiplier", "默认 1")}
        {model.kind === "ray" && model.duration && (
          <label className="min-w-0 text-xs text-foreground-muted">
            计时范围
            <select value={Number(!!value.includeStartup)} className={field}
              onChange={e => set({ includeStartup: e.target.value === "1" })}>
              <option value="0">仅照射期间</option>
              <option value="1">含启动等待</option>
            </select>
          </label>
        )}
        {result.defaultInterval !== null && numeric(`${intervalLabel}（秒）`, "interval", `默认 ${formatStat(result.defaultInterval)}`)}
      </div>
      {model.kind === "poison" && result.layerLimit > 1 &&
        <p className="text-xs leading-5 text-foreground-muted">多层毒伤暂按层数相乘。自动跳数按连续攻击的平均值计算。</p>}
      {model.kind === "ray" && model.duration && value.includeStartup &&
        <p className="text-xs leading-5 text-foreground-muted">从启动到本轮照射结束计时。每经过一个完整的照射间隔计一次伤害。</p>}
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
      {result.warning && <p role="note" className="font-medium text-accent">{result.warning}</p>}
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
      {result.duration > 0 && <p className="text-accent">攻击持续时间比例 +{formatStat(result.duration * 100)}%。{result.extended ? "命中段数需单独确认。" : "单次伤害不变。"}
        {result.extended && "可填入实测命中段数和间隔。"}
      </p>}
      <p className="text-foreground-muted">{note}</p>
    </div>
  );
}
