import Link from "next/link";
import { ArrowUpRight, Layers3 } from "lucide-react";
import { HuntingGrowthChart } from "@/components/HuntingGrowthChart";
import { getMultiplierFactorStyle } from "@/components/multiplier-badge-styles";
import {
  HUNTING_GROWTH,
  type HuntingGrowthKind,
  type HuntingGrowthRow,
} from "@/lib/hunting-growth";
import {
  MULTIPLIER_FACTORS,
  resolveMultiplierFactorHref,
  type MultiplierFactorId,
} from "@/lib/multiplier-data";

const TRACK_META: Record<
  HuntingGrowthKind,
  {
    bonusLabel: string;
    costUnit: string;
    color: string;
    showMultiplier: boolean;
    factorId?: MultiplierFactorId;
  }
> = {
  level: { bonusLabel: "血量加成", costUnit: "经验", color: "#f87171", showMultiplier: false },
  attack: {
    bonusLabel: "攻击力加成",
    costUnit: "金币",
    color: "#e2c38b",
    showMultiplier: true,
    factorId: "game-mode",
  },
};

function FactorBar({ bonusLabel, factorId }: { bonusLabel: string; factorId: MultiplierFactorId }) {
  const factorLabel = MULTIPLIER_FACTORS.find((factor) => factor.id === factorId)?.label ?? factorId;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line-subtle px-4 py-2.5 sm:px-5">
      <p className="text-sm text-foreground-muted">
        {bonusLabel}属于<span className="text-foreground-secondary">{factorLabel}</span>，对全部伤害生效
      </p>
      <Link
        href={resolveMultiplierFactorHref(factorId, { view: "providers" })}
        prefetch={false}
        className={`inline-flex min-h-7 touch-manipulation items-center gap-1 rounded-badge border px-2 py-1 text-xs font-semibold transition-[filter] hover:brightness-125 focus-visible:outline-none focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4 ${getMultiplierFactorStyle(factorId)}`}
      >
        <Layers3 aria-hidden="true" className="h-3.5 w-3.5" />
        {factorLabel}
        <ArrowUpRight aria-hidden="true" className="h-3 w-3 opacity-70" />
      </Link>
    </div>
  );
}

function formatInteger(value: number): string {
  return value.toLocaleString("zh-CN");
}

function formatBonus(value: number): string {
  return `+${formatInteger(Math.round(value * 100))}%`;
}

function formatMultiplier(value: number): string {
  return `×${Number((1 + value).toFixed(2))}`;
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0 px-4 py-3 sm:px-5">
      <dt className="text-xs leading-5 text-foreground-subtle">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold leading-7 text-foreground tabular-nums">
        {value}
        {note && <span className="ml-1.5 text-xs font-normal text-foreground-subtle">{note}</span>}
      </dd>
    </div>
  );
}

function GrowthTable({
  rows,
  kind,
  purchasableMaxLevel,
}: {
  rows: HuntingGrowthRow[];
  kind: HuntingGrowthKind;
  purchasableMaxLevel: number;
}) {
  const meta = TRACK_META[kind];

  return (
    <table className="w-full text-sm tabular-nums">
      <thead className="bg-surface-3/80 text-foreground-secondary">
        <tr>
          <th scope="col" className="whitespace-nowrap px-2.5 py-2.5 text-left font-medium sm:px-5">等级</th>
          <th scope="col" className="whitespace-nowrap px-2.5 py-2.5 text-right font-medium sm:px-5">{meta.bonusLabel}</th>
          <th scope="col" className="whitespace-nowrap px-2.5 py-2.5 text-right font-medium sm:px-5">本级{meta.costUnit}</th>
          <th scope="col" className="whitespace-nowrap px-2.5 py-2.5 text-right font-medium sm:px-5">累计{meta.costUnit}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const beyondShop = row.level > purchasableMaxLevel;
          return (
            <tr
              key={row.level}
              className={`border-t border-line-subtle ${beyondShop ? "bg-amber-400/[0.04]" : ""}`}
            >
              <td className="whitespace-nowrap px-2.5 py-2 text-foreground-secondary sm:px-5">
                {row.level}
                {beyondShop && (
                  <span className="ml-1.5 rounded-badge border border-amber-400/40 px-1 py-px text-[11px] text-amber-200/90 sm:ml-2 sm:px-1.5">
                    非商店
                  </span>
                )}
              </td>
              <td className="whitespace-nowrap px-2.5 py-2 text-right sm:px-5">
                <span style={{ color: row.level === 0 ? undefined : meta.color }}>
                  {row.level === 0 ? <span className="text-foreground-subtle">0%</span> : formatBonus(row.bonus)}
                </span>
                {meta.showMultiplier && (
                  <span className="ml-2 hidden min-w-[3.25rem] text-left text-xs text-foreground-subtle sm:inline-block">
                    {formatMultiplier(row.bonus)}
                  </span>
                )}
              </td>
              <td className="whitespace-nowrap px-2.5 py-2 text-right text-foreground-secondary sm:px-5">
                {row.cost === null ? <span className="text-foreground-faint">—</span> : formatInteger(row.cost)}
              </td>
              <td className="whitespace-nowrap px-2.5 py-2 text-right text-foreground-secondary sm:px-5">
                {row.totalCost === null ? <span className="text-foreground-faint">—</span> : formatInteger(row.totalCost)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function HuntingGrowth({ kind }: { kind: HuntingGrowthKind }) {
  const track = HUNTING_GROWTH[kind];
  const meta = TRACK_META[kind];
  const purchasable = track.rows.filter((row) => row.totalCost !== null);
  const shopMax = purchasable.at(-1)!;
  const absoluteMax = track.rows.at(-1)!;
  const hasBeyondShop = absoluteMax.level > shopMax.level;

  return (
    <section id={`growth-${kind}`} className="not-prose my-5 scroll-mt-20 overflow-hidden rounded-panel border border-line bg-surface-2/50">
      {meta.factorId && <FactorBar bonusLabel={meta.bonusLabel} factorId={meta.factorId} />}
      <dl className="grid grid-cols-2 divide-line-subtle border-b border-line-subtle sm:grid-cols-4 sm:divide-x">
        <Stat
          label={hasBeyondShop ? "商店满级" : "满级"}
          value={`${shopMax.level} 级`}
        />
        <Stat label={`累计${meta.costUnit}`} value={formatInteger(shopMax.totalCost ?? 0)} />
        <Stat
          label={meta.bonusLabel}
          value={formatBonus(shopMax.bonus)}
          note={meta.showMultiplier ? formatMultiplier(shopMax.bonus) : undefined}
        />
        {hasBeyondShop ? (
          <Stat
            label={`配置上限 ${absoluteMax.level} 级`}
            value={formatBonus(absoluteMax.bonus)}
            note={meta.showMultiplier ? formatMultiplier(absoluteMax.bonus) : undefined}
          />
        ) : (
          <Stat
            label={`末级所需${meta.costUnit}`}
            value={formatInteger(shopMax.cost ?? 0)}
          />
        )}
      </dl>

      <div className="border-b border-line-subtle px-2 pb-2 pt-4 sm:px-4">
        <HuntingGrowthChart
          points={purchasable.map((row) => ({
            level: row.level,
            bonus: row.bonus,
            totalCost: row.totalCost ?? 0,
          }))}
          color={meta.color}
          bonusLabel={meta.bonusLabel}
          costLabel={`累计${meta.costUnit}`}
        />
        <p className="px-2 pt-1 text-center text-xs text-foreground-subtle">
          横轴为累计{meta.costUnit}，纵轴为{meta.bonusLabel}
        </p>
      </div>

      <GrowthTable rows={track.rows} kind={kind} purchasableMaxLevel={track.purchasableMaxLevel} />
    </section>
  );
}
