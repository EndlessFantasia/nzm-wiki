"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Calculator as CalculatorIcon } from "lucide-react";
import { CatalogLink } from "@/components/CatalogLink";
import { FadeInImage } from "@/components/FadeInImage";
import { DamageSourceMultiplierBadges } from "@/components/MultiplierBadges";
import { useWeaponDetail } from "@/components/WeaponDetailContext";
import type { ElementType } from "@/types";
import { getAssetPath } from "@/lib/path";
import { revealLocatedTarget } from "@/lib/locate-target";
import { buildDamageProfile } from "@/lib/multiplier-data";
import {
  importToCalculator,
  useCalculatorOpen,
  type CalculatorImport,
} from "@/lib/calculator-bridge";
import {
  getHealthSettlementDefinition,
  type WeaponHealthSettlementType,
} from "@/lib/weapon-health-settlement";
import {
  getFullReloadTime,
  getResolvedFieldValue,
  type ConsumerDamageSource,
  type ConsumerDamageSourceSummary,
  type ConsumerField,
  type WeaponCatalogEntry,
} from "@/lib/weapon-consumers";
import { RARITY_KEY_MAP, RARITY_CARD_STYLES } from "@/constants/common";

type DisplaySource = ConsumerDamageSource | ConsumerDamageSourceSummary;

// TODO(multiplier): 待武器伤害信息层级重做后，再恢复伤害来源的适用乘区徽标。
const SHOW_WEAPON_DAMAGE_SOURCE_MULTIPLIERS = false;

const TOUGHNESS_LABELS = {
  none: "无",
  impulse: "冲击",
  penetration: "贯穿",
  explosion: "爆炸",
} as const;

const ELEMENT_ICONS: Record<ElementType, string> = {
  火焰: "/icons/elements/fire.png",
  寒冷: "/icons/elements/cryo.png",
  电弧: "/icons/elements/shock.png",
  腐蚀: "/icons/elements/corossive.png",
  物理: "/icons/elements/kinetic.png",
};

/** 安全保留 1 位小数，避免 IEEE 754 toFixed 陷阱（如 0.15→0.1） */
function round1(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1);
}

/** 百分比格式化：整数去小数，非整数1位 */
function formatPercent(rate: number): string {
  const pct = Math.round(rate * 100 * 10) / 10; // round to 1 decimal
  if (Math.abs(pct - Math.round(pct)) < 0.001) return String(Math.round(pct));
  return pct.toFixed(1);
}

/** 最多保留 2 位小数，尾部 0 去掉，至少保 1 位 */
function formatPrecise(n: number | undefined): string {
  if (n === undefined) return "-";
  const fixed = (Math.round(n * 100) / 100).toFixed(2);
  return fixed.replace(/0+$/, "").replace(/\.$/, ".0");
}

function formatDamageValue(
  base: number | undefined,
  hpMultiplier = 500,
  pellets?: number,
): string {
  if (base === undefined) return "-";

  const damage = round1(base * hpMultiplier);
  if (pellets && pellets > 1) {
    return `${damage} × ${pellets}`;
  }
  return damage;
}

function formatDamage(mode: DisplaySource, hpMultiplier = 500): string {
  return formatDamageValue(
    getResolvedFieldValue(mode.damage.base),
    hpMultiplier,
    getResolvedFieldValue(mode.fire.pellets),
  );
}

function formatMeter(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "-";
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) return "-";
  return `${round1(numberValue)}m`;
}

function formatAttenuationLimit(
  scale: number | string | null | undefined,
): string {
  const scaleValue = Number(scale);
  if (!Number.isFinite(scaleValue)) {
    return "-";
  }
  return `${formatPercent(1 - scaleValue)}%`;
}

function WeaponImage({ name, size = "normal" }: { name: string; size?: "small" | "normal" }) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return null;
  }

  const height = size === "small" ? "h-24" : "h-28";

  return (
    <div className={`relative ${height} w-full overflow-hidden`}>
      <FadeInImage
        src={getAssetPath(`/icons/weapons/normal/${name}.png`)}
        alt={name}
        width={320}
        height={160}
        className="mx-auto h-full w-auto object-contain"
        onError={() => setHasError(true)}
      />
    </div>
  );
}

function withUnit(value: string, unit: string): string {
  return value === "-" ? value : `${value}${unit}`;
}

function formatValue(val: number | undefined): string {
  if (val === undefined || val === -1) return "-";
  return String(val);
}

function formatSeconds(value: number): string {
  return `${value.toFixed(3).replace(/0+$/, "").replace(/\.$/, ".0")}s`;
}

function getBurstCycleDuration(
  count: number | undefined,
  interval: number | undefined,
  subFireInterval: number | undefined,
): number | undefined {
  if (
    count === undefined ||
    !Number.isFinite(count) ||
    count <= 1 ||
    interval === undefined ||
    !Number.isFinite(interval) ||
    interval <= 0 ||
    subFireInterval === undefined ||
    !Number.isFinite(subFireInterval) ||
    subFireInterval < 0
  ) {
    return undefined;
  }

  return interval + (count - 1) * subFireInterval;
}

export function formatBurstCycle(
  count: number | undefined,
  interval: number | undefined,
  subFireInterval: number | undefined,
): string {
  const duration = getBurstCycleDuration(count, interval, subFireInterval);
  return duration === undefined
    ? "-"
    : `${count} 发 / ${formatSeconds(duration)}`;
}

export function formatBurstCycleDuration(
  count: number | undefined,
  interval: number | undefined,
  subFireInterval: number | undefined,
): string {
  const duration = getBurstCycleDuration(count, interval, subFireInterval);
  return duration === undefined ? "-" : formatSeconds(duration);
}

export function formatLimitedBurstDuration(
  limit: number | undefined,
  subFireInterval: number | undefined,
): string {
  if (
    limit === undefined ||
    !Number.isInteger(limit) ||
    limit <= 1 ||
    subFireInterval === undefined ||
    !Number.isFinite(subFireInterval) ||
    subFireInterval <= 0
  ) {
    return "-";
  }

  return formatSeconds((limit - 1) * subFireInterval);
}

export function formatFireRate(
  rpm: number | undefined,
  interval: number | undefined,
  subFireCount: number | undefined,
  subFireInterval: number | undefined,
): string {
  const burstCycleDuration = getBurstCycleDuration(
    subFireCount,
    interval,
    subFireInterval,
  );
  if (burstCycleDuration !== undefined && subFireCount !== undefined) {
    return String(Math.round((subFireCount * 60) / burstCycleDuration));
  }

  return formatValue(rpm === undefined ? undefined : Math.round(rpm));
}

function isMeleeWeapon(weapon: {
  useType?: string;
  weaponType: ConsumerField<string>;
  weaponTypeId: ConsumerField<number>;
}): boolean {
  return (
    getResolvedFieldValue(weapon.weaponTypeId) === 13 ||
    weapon.useType === "近战武器" ||
    getResolvedFieldValue(weapon.weaponType) === "近战武器"
  );
}

function getHealthSettlementType(
  source: ConsumerDamageSource,
): WeaponHealthSettlementType | undefined {
  return getResolvedFieldValue(source.health.type);
}

function formatHealthSettlementValue(
  source: ConsumerDamageSource,
  hpMultiplier = 500,
): string {
  const type = getHealthSettlementType(source);
  if (!type) return "-";
  const definition = getHealthSettlementDefinition(type);
  if (definition.valueFormat === "attack-coefficient") {
    return formatDamage(source, hpMultiplier);
  }

  const scale = getResolvedFieldValue(source.health.scale);
  const base = getResolvedFieldValue(source.health.base);
  if (definition.valueFormat === "percentage") {
    const values = [
      scale !== undefined ? `${formatPercent(scale)}%` : undefined,
      base !== undefined && base !== 0 ? `${formatPrecise(base)} 点` : undefined,
    ].filter((value): value is string => value !== undefined);
    return values.join(" + ") || "-";
  }

  const values = [
    scale !== undefined ? `系数 ${formatPrecise(scale)}` : undefined,
    base !== undefined && base !== 0 ? `固定值 ${formatPrecise(base)}` : undefined,
  ].filter((value): value is string => value !== undefined);
  return values.join(" / ") || "-";
}

function formatElementRate(source: DisplaySource): string {
  const rate = getResolvedFieldValue(source.elementAddRate);
  return rate === undefined ? "-" : `${formatPercent(rate)}%`;
}

function getUniformMeleeWeakness(
  sources: readonly DisplaySource[],
): number | undefined {
  const values = sources.map((source) =>
    getResolvedFieldValue(source.enableWeakness) === true
      ? getResolvedFieldValue(source.weaknessMultiplier)
      : undefined,
  );
  const first = values[0];
  return first !== undefined && values.every((value) => value === first)
    ? first
    : undefined;
}

function MeleeCatalogStats({
  sources,
  hpMultiplier,
}: {
  sources: readonly ConsumerDamageSourceSummary[];
  hpMultiplier: number;
}) {
  const weakness = getUniformMeleeWeakness(sources);
  const allCritical = sources.every(
    (source) => getResolvedFieldValue(source.enableCritical) === true,
  );

  return (
    <div
      className={`mt-4 h-40 ${sources.length < 3 ? "flex flex-col justify-center" : ""}`}
    >
      <table
        className={`w-full table-fixed text-base leading-6 tabular-nums ${sources.length >= 3 ? "h-[121px]" : ""}`}
      >
        <caption className="sr-only">近战攻击连段数值</caption>
        <colgroup>
          <col className="w-[27%]" />
          <col className="w-[27%]" />
          <col className="w-[25%]" />
          <col className="w-[21%]" />
        </colgroup>
        <thead className="text-foreground-subtle">
          <tr>
            <th className="text-left font-normal">招式</th>
            <th className="text-right font-normal">伤害</th>
            <th className="text-right font-normal">元素异常</th>
            <th className="text-right font-normal">破韧</th>
          </tr>
        </thead>
        <tbody>
          {sources.map((source) => (
            <tr key={source.id}>
              <th className="text-left font-normal text-foreground-subtle">
                {source.name}
              </th>
              <td className="text-right text-foreground-strong">
                {formatDamage(source, hpMultiplier)}
              </td>
              <td className="text-right text-foreground-strong">
                {formatElementRate(source)}
              </td>
              <td className="text-right text-foreground-strong">
                {formatPrecise(getResolvedFieldValue(source.damage.toughness))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="mt-2 grid min-h-6 grid-cols-2 gap-x-6 text-base leading-6">
        <div className="flex min-w-0 justify-between gap-3">
          <dt className="text-foreground-subtle">弱点倍率</dt>
          <dd className="text-foreground-strong">
            {weakness === undefined ? "-" : `${formatValue(weakness)}×`}
          </dd>
        </div>
        <div className="flex min-w-0 justify-between gap-3">
          <dt className="text-foreground-subtle">暴击</dt>
          <dd className="text-foreground-strong">{allCritical ? "可暴击" : "-"}</dd>
        </div>
      </dl>
    </div>
  );
}

function MeleeDetailStats({
  sources,
  hpMultiplier,
}: {
  sources: readonly ConsumerDamageSource[];
  hpMultiplier: number;
}) {
  const groups = sources.reduce<
    { label?: string; sources: ConsumerDamageSource[] }[]
  >((result, source) => {
    const current = result.at(-1);
    if (!current || current.label !== source.label) {
      result.push({ label: source.label, sources: [source] });
    } else {
      current.sources.push(source);
    }
    return result;
  }, []);
  const showGroupLabels = groups.some((group) => group.label !== undefined);

  return (
    <div className="mb-4">
      <h2 className="mb-2 text-sm font-semibold text-foreground-muted">近战连段</h2>
      {sources.map((source) => (
        <span
          key={source.id}
          id={`damage-source-${source.id}`}
          aria-hidden="true"
          className="block h-0 scroll-mt-24"
        />
      ))}
      <div className="space-y-4">
        {groups.map((group, groupIndex) => {
          const weakness = getUniformMeleeWeakness(group.sources);
          const allCritical = group.sources.every(
            (source) => getResolvedFieldValue(source.enableCritical) === true,
          );
          const allWeakness = group.sources.every(
            (source) => getResolvedFieldValue(source.enableWeakness) === true,
          );
          const title = group.label ?? "近战连段";

          return (
            <section key={`${title}-${groupIndex}`}>
              {showGroupLabels && (
                <h3 className="mb-1.5 text-sm font-semibold text-foreground-secondary">
                  {group.label ?? "默认模式"}
                </h3>
              )}
              <table className="w-full table-fixed text-sm leading-6 tabular-nums">
                <caption className="sr-only">{title}数值</caption>
                <colgroup>
                  <col className="w-1/4" />
                  <col className="w-1/4" />
                  <col className="w-1/4" />
                  <col className="w-1/4" />
                </colgroup>
                <thead className="text-foreground-subtle">
                  <tr>
                    <th className="text-left font-normal">招式</th>
                    <th aria-hidden="true" />
                    <th aria-hidden="true" />
                    <th aria-hidden="true" />
                  </tr>
                </thead>
                <tbody>
                  {group.sources.map((source) => (
                    <tr key={source.id}>
                      <th className="text-left font-normal text-foreground-subtle">
                        {source.name}
                      </th>
                      <td className="pl-1 sm:pl-3">
                        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
                          <span className="text-foreground-subtle">伤害</span>
                          <span className="text-foreground-strong">
                            {formatDamage(source, hpMultiplier)}
                          </span>
                        </div>
                      </td>
                      <td className="pl-1 sm:pl-3">
                        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
                          <span className="text-foreground-subtle">元素异常</span>
                          <span className="text-foreground-strong">
                            {formatElementRate(source)}
                          </span>
                        </div>
                      </td>
                      <td className="pl-1 sm:pl-3">
                        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
                          <span className="text-foreground-subtle">破韧</span>
                          <span className="text-foreground-strong">
                            {formatPrecise(
                              getResolvedFieldValue(source.damage.toughness),
                            )}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="grid grid-cols-2 items-baseline gap-x-3 gap-y-1.5 text-sm leading-6 tabular-nums sm:grid-cols-4 sm:gap-x-0">
                <span className="text-left text-foreground-subtle">通用属性</span>
                <div className="flex justify-between gap-2 pl-3">
                  <span className="text-foreground-subtle">弱点倍率</span>
                  <span className="text-foreground-strong">
                    {weakness === undefined
                      ? "-"
                      : `${formatValue(weakness)}×`}
                  </span>
                </div>
                <div className="flex justify-between gap-2 pl-3">
                  <span className="text-foreground-subtle">暴击</span>
                  <span className="text-foreground-strong">
                    {allCritical ? "可暴击" : "否"}
                  </span>
                </div>
                <div className="flex justify-between gap-2 pl-3">
                  <span className="text-foreground-subtle">弱点</span>
                  <span className="text-foreground-strong">
                    {allWeakness ? "可弱点" : "否"}
                  </span>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/**
 * 简洁模式卡片 - 只有名称、图片、元素图标
 */
function SimpleCard({ weapon }: { weapon: WeaponCatalogEntry }) {
  const mode = weapon.mainSource;

  const rarity = getResolvedFieldValue(weapon.rarity);
  const rarityKey = rarity ? RARITY_KEY_MAP[rarity] : "common";
  const rarityStyle = RARITY_CARD_STYLES[rarityKey];
  const element = mode
    ? getResolvedFieldValue(mode.element)
    : getResolvedFieldValue(weapon.element);
  const elementIcon = element ? ELEMENT_ICONS[element] : undefined;

  return (
    <div className="catalog-card min-w-0">
      <CatalogLink
        href={`/weapons${weapon.table === "td" ? "/td" : ""}/${encodeURIComponent(weapon.slug)}`}
      >
        <div
          className={`catalog-card-frame rounded-card border-2 ${rarityStyle.border} ${rarityStyle.bg} p-3`}
        >
        {elementIcon && (
          <div className="absolute right-2 top-2 z-10">
            <Image
              src={getAssetPath(elementIcon)}
              alt={element ?? ""}
              width={20}
              height={20}
            />
          </div>
        )}
        <h3 className="mb-2 text-base font-semibold text-foreground-strong">{weapon.title}</h3>
        <WeaponImage name={weapon.title} size="small" />
        {!mode && <div className="mt-2 text-xs text-foreground-subtle">不可攻击</div>}
        </div>
      </CatalogLink>
      {SHOW_WEAPON_DAMAGE_SOURCE_MULTIPLIERS && mode && (
        <DamageSourceMultiplierBadges
          profile={buildDamageProfile(mode)}
          className="mt-1.5 justify-center"
        />
      )}
    </div>
  );
}

/**
 * 详细模式卡片 - 显示更多属性
 */
function DetailedCard({ weapon }: { weapon: WeaponCatalogEntry }) {
  const mode = weapon.mainSource;

  const rarity = getResolvedFieldValue(weapon.rarity);
  const rarityKey = rarity ? RARITY_KEY_MAP[rarity] : "common";
  const rarityStyle = RARITY_CARD_STYLES[rarityKey];
  const element = mode
    ? getResolvedFieldValue(mode.element)
    : getResolvedFieldValue(weapon.element);
  const elementIcon = element ? ELEMENT_ICONS[element] : undefined;
  const tags = weapon.tags;
  const hpMul = weapon.table === "td" ? 400 : 500;
  const isMelee = isMeleeWeapon(weapon);
  const weaponType = getResolvedFieldValue(weapon.weaponType);
  const scope = getResolvedFieldValue(weapon.scope);
  const fullReload = getFullReloadTime(weapon.changeClip);
  const chargeTime = weapon.activeSkill
    ? getResolvedFieldValue(weapon.activeSkill.chargeTime)
    : undefined;

  if (!mode) {
    return (
      <CatalogLink
        href={`/weapons${weapon.table === "td" ? "/td" : ""}/${encodeURIComponent(weapon.slug)}`}
        className="catalog-card block"
      >
        <div
          className={`catalog-card-frame flex h-[408px] w-full min-w-0 flex-col rounded-card border-2 ${rarityStyle.border} ${rarityStyle.bg} p-5`}
        >
          <h3 className="text-xl font-semibold text-foreground-strong">{weapon.title}</h3>
          <div className="mt-1 text-sm text-foreground-muted">{weapon.useType}</div>
          <WeaponImage name={weapon.title} />
          <div className="mt-auto border-t border-line pt-3 text-sm text-foreground-subtle">
            不可攻击
          </div>
        </div>
      </CatalogLink>
    );
  }

  return (
    <div className="catalog-card min-w-0">
      <CatalogLink
        href={`/weapons${weapon.table === "td" ? "/td" : ""}/${encodeURIComponent(weapon.slug)}`}
      >
        <div
          className={`catalog-card-frame w-full min-w-0 rounded-card border-2 ${rarityStyle.border} ${rarityStyle.bg} p-5`}
        >
        {elementIcon && (
          <div className="absolute right-4 top-4 z-10">
            <Image
              src={getAssetPath(elementIcon)}
              alt={element ?? ""}
              width={28}
              height={28}
            />
          </div>
        )}

        <h3 className="text-xl font-semibold text-foreground-strong">{weapon.title}</h3>
        <div className="mt-1 mb-4 flex flex-wrap items-center gap-1.5 text-sm text-foreground-muted">
          {weapon.useType && <span>{weapon.useType}</span>}
          {weaponType && (!isMelee || weaponType !== weapon.useType) && (
            <span>· {weaponType}</span>
          )}
          {scope && !isMelee && <span>· {scope}</span>}
          {tags.map((tag) => (
            <span key={tag}>· {tag}</span>
          ))}
        </div>

        <div className="flex justify-center">
          <FadeInImage
            src={getAssetPath(`/icons/weapons/normal/${weapon.title}.png`)}
            alt={weapon.title || ""}
            width={320}
            height={160}
            className="h-auto w-full max-w-[320px] object-contain"
          />
        </div>

        {isMelee ? (
          <MeleeCatalogStats sources={weapon.meleeSources} hpMultiplier={hpMul} />
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-y-2 text-base tabular-nums sm:grid-cols-2 sm:gap-x-6">
            <div className="flex justify-between">
                <span className="text-foreground-subtle">单发伤害</span>
                <span className="text-foreground-strong">{formatDamage(mode, hpMul)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-foreground-subtle">射速</span>
                <span className="text-foreground-strong">
                  {formatValue(
                    !weapon.previewRpm ||
                      getResolvedFieldValue(weapon.previewRpm) === undefined
                      ? undefined
                      : Math.round(getResolvedFieldValue(weapon.previewRpm)!),
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-foreground-subtle">弹夹</span>
                <span className="text-foreground-strong">
                  {formatValue(getResolvedFieldValue(weapon.magazine))}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-foreground-subtle">总弹量</span>
                <span className="text-foreground-strong">
                  {formatValue(getResolvedFieldValue(weapon.totalAmmo))}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-foreground-subtle">弱点倍率</span>
                <span className="text-foreground-strong">
                  {getResolvedFieldValue(mode.enableWeakness) === true
                    ? withUnit(
                        formatPrecise(
                          getResolvedFieldValue(mode.weaknessMultiplier),
                        ),
                        "×",
                      )
                    : "-"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-foreground-subtle">破韧伤害</span>
                <span className="text-foreground-strong">
                  {formatPrecise(getResolvedFieldValue(mode.damage.toughness))}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-foreground-subtle">换弹时间</span>
                <span className="text-foreground-strong">
                  {fullReload === undefined
                    ? "-"
                    : `${(Math.ceil(fullReload * 100) / 100).toFixed(2)}s`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-foreground-subtle">技能冷却</span>
                <span className="text-foreground-strong">
                  {withUnit(formatValue(chargeTime), "s")}
                </span>
              </div>
          </div>
        )}
        </div>
      </CatalogLink>
      {SHOW_WEAPON_DAMAGE_SOURCE_MULTIPLIERS && (
        <DamageSourceMultiplierBadges
          profile={buildDamageProfile(mode)}
          className="mt-1.5 justify-center"
        />
      )}
    </div>
  );
}

/**
 * 列表页武器卡片
 */
export function WeaponCard({
  weapon,
  showDetails = false,
}: {
  weapon: WeaponCatalogEntry;
  showDetails?: boolean;
}) {
  if (showDetails) {
    return <DetailedCard weapon={weapon} />;
  }
  return <SimpleCard weapon={weapon} />;
}

/**
 * 单个模式属性面板（标准 9 字段网格）
 */
export function ModeStats({
  mode,
  showName,
  compact,
  hpMultiplier = 500,
  weaponTitle,
}: {
  mode: ConsumerDamageSource;
  showName: boolean;
  compact?: boolean;
  hpMultiplier?: number;
  weaponTitle?: string;
}) {
  const rpm = getResolvedFieldValue(mode.fire.rpm);
  const interval = getResolvedFieldValue(mode.fire.interval);
  const subFireCount = getResolvedFieldValue(mode.fire.subFireCount);
  const subFireInterval = getResolvedFieldValue(mode.fire.subFireInterval);
  const attackInterval = getResolvedFieldValue(mode.attack.interval);
  const attackCount = getResolvedFieldValue(mode.attack.count);
  const attackIntervalDisplay =
    attackInterval === undefined
      ? "-"
      : formatSeconds(attackInterval);
  const toughness = getResolvedFieldValue(mode.damage.toughness);
  const toughnessType = getResolvedFieldValue(mode.toughness);
  const weaknessMultiplier = getResolvedFieldValue(mode.weaknessMultiplier);
  const enableWeakness = getResolvedFieldValue(mode.enableWeakness) === true;
  const enableCritical = getResolvedFieldValue(mode.enableCritical) === true;
  const elementAddRate = getResolvedFieldValue(mode.elementAddRate);
  const healthType = getHealthSettlementType(mode);
  const healthDefinition = healthType
    ? getHealthSettlementDefinition(healthType)
    : undefined;

  if (mode.cadenceDisplay === "burst_timing_only") {
    return (
      <div id={`damage-source-${mode.id}`} className="mb-3 scroll-mt-24">
        {showName && (
          <h3 className="mb-1.5 text-sm font-semibold text-foreground-secondary">
            {mode.name}
          </h3>
        )}
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm sm:grid-cols-3">
          <Stat
            label="连发间隔"
            value={
              subFireInterval === undefined
                ? "-"
                : formatSeconds(subFireInterval)
            }
          />
          <Stat
            label="连发冷却"
            value={interval === undefined ? "-" : formatSeconds(interval)}
          />
          <Stat
            label="连发周期"
            value={formatBurstCycleDuration(
              subFireCount,
              interval,
              subFireInterval,
            )}
          />
        </div>
      </div>
    );
  }

  if (healthDefinition?.kind === "recovery") {
    return (
      <div id={`damage-source-${mode.id}`} className="mb-3 scroll-mt-24">
        {showName && (
          <h3 className="mb-1.5 text-sm font-semibold text-foreground-secondary">
            {mode.name}
          </h3>
        )}
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm sm:grid-cols-3">
          <Stat
            label={healthDefinition.label}
            value={formatHealthSettlementValue(mode, hpMultiplier)}
          />
          {attackInterval !== undefined && (
            <Stat label="结算间隔" value={attackIntervalDisplay} />
          )}
          {attackCount !== undefined && (
            <Stat label="结算次数" value={String(attackCount)} />
          )}
        </div>
      </div>
    );
  }

  const healthLabel = healthDefinition?.label ?? "伤害";
  const burstCycleDuration = getBurstCycleDuration(
    subFireCount,
    interval,
    subFireInterval,
  );
  const cadenceStats =
    mode.burstLimit !== undefined ? (
      <>
        <Stat label="连发上限" value={`${mode.burstLimit} 发`} />
        <Stat
          label="连发间隔"
          value={
            subFireInterval === undefined ? "-" : formatSeconds(subFireInterval)
          }
        />
        <Stat
          label="连发耗时"
          value={formatLimitedBurstDuration(mode.burstLimit, subFireInterval)}
        />
      </>
    ) : burstCycleDuration === undefined ? (
      <>
        <Stat label="射速" value={formatFireRate(rpm, interval, undefined, undefined)} />
        <Stat
          label={mode.id === "mi-fa-liu-dan" ? "连发冷却" : "射击间隔"}
          value={interval ? formatSeconds(interval) : "-"}
        />
        <div className="hidden sm:block">
          <Stat
            label="破韧类型"
            value={toughnessType ? TOUGHNESS_LABELS[toughnessType] : "-"}
          />
        </div>
      </>
    ) : (
      <>
        <Stat
          label="平均射速"
          value={formatFireRate(rpm, interval, subFireCount, subFireInterval)}
        />
        <Stat
          label="连发周期"
          value={formatBurstCycle(subFireCount, interval, subFireInterval)}
        />
        <Stat
          label="连发间隔"
          value={
            subFireInterval === undefined ? "-" : formatSeconds(subFireInterval)
          }
        />
      </>
    );

  return (
    <div id={`damage-source-${mode.id}`} className="mb-3 scroll-mt-24">
      {showName && (
        <h3 className="mb-1.5 text-sm font-semibold text-foreground-secondary">
          {mode.name}
          <ImportToCalculatorButton
            payload={buildCalculatorImport(mode, hpMultiplier, weaponTitle)}
          />
        </h3>
      )}
      {SHOW_WEAPON_DAMAGE_SOURCE_MULTIPLIERS && (
        <DamageSourceMultiplierBadges
          profile={buildDamageProfile(mode)}
          className="mb-2"
        />
      )}

      {compact ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 text-sm">
          {attackInterval === undefined ? (
            cadenceStats
          ) : (
            <>
              <Stat label="攻击间隔" value={attackIntervalDisplay} />
              {attackCount !== undefined && (
                <Stat label="攻击次数" value={String(attackCount)} />
              )}
            </>
          )}
        </div>
      ) : (interval === undefined || interval === 0) && attackInterval === undefined ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 text-sm">
          <Stat label={healthLabel} value={formatDamage(mode, hpMultiplier)} />
          <Stat label="单发破韧值" value={formatPrecise(toughness)} />
          <Stat label="弱点倍率" value={enableWeakness ? formatValue(weaknessMultiplier) : "-"} />
          <Stat
            label="元素异常概率"
            value={
              elementAddRate === undefined
                ? "-"
                : `${formatPercent(elementAddRate)}%`
            }
          />
          <Stat label="暴击" value={enableCritical ? "可暴击" : "否"} />
          <Stat label="弱点" value={enableWeakness ? "可弱点" : "否"} />
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 text-sm">
          <Stat label={healthLabel} value={formatDamage(mode, hpMultiplier)} />
          <Stat label="单发破韧值" value={formatPrecise(toughness)} />
          <Stat label="弱点倍率" value={enableWeakness ? formatValue(weaknessMultiplier) : "-"} />
          <Stat
            label="元素异常概率"
            value={
              elementAddRate === undefined
                ? "-"
                : `${formatPercent(elementAddRate)}%`
            }
          />
          <Stat label="暴击" value={enableCritical ? "可暴击" : "否"} />
          <Stat label="弱点" value={enableWeakness ? "可弱点" : "否"} />
          {attackInterval === undefined ? (
            cadenceStats
          ) : (
            <>
              <Stat label="攻击间隔" value={attackIntervalDisplay} />
              {attackCount !== undefined && (
                <Stat label="攻击次数" value={String(attackCount)} />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-1">
      <span className="text-foreground-subtle shrink-0">{label}</span>
      <span className="text-foreground-strong text-right tabular-nums">{value}</span>
    </div>
  );
}

function buildCalculatorImport(
  mode: ConsumerDamageSource,
  hpMultiplier: number,
  weaponTitle: string | undefined,
): CalculatorImport | undefined {
  if (mode.cadenceDisplay === "burst_timing_only") return undefined;
  const healthType = getHealthSettlementType(mode);
  if (healthType && getHealthSettlementDefinition(healthType).kind === "recovery") {
    return undefined;
  }
  const damageBase = getResolvedFieldValue(mode.damage.base);
  if (damageBase === undefined) return undefined;
  return {
    source: [weaponTitle, mode.name].filter(Boolean).join(" · "),
    baseDamage: damageBase * hpMultiplier,
    pellets: getResolvedFieldValue(mode.fire.pellets),
    weaknessMultiplier: getResolvedFieldValue(mode.weaknessMultiplier),
    enableWeakness: getResolvedFieldValue(mode.enableWeakness) === true,
    enableCritical: getResolvedFieldValue(mode.enableCritical) === true,
  };
}

// 仅在浮动计算器打开时显示
function ImportToCalculatorButton({ payload }: { payload: CalculatorImport | undefined }) {
  const calculatorOpen = useCalculatorOpen();
  if (!calculatorOpen || !payload) return null;
  return (
    <button
      type="button"
      onClick={() => importToCalculator(payload)}
      title="导入计算器"
      aria-label={`将${payload.source}导入计算器`}
      className="ml-1.5 hidden h-4 w-4 items-center justify-center rounded-control align-[-2px] text-foreground-subtle outline-none transition-colors hover:text-amber-200 focus-visible:text-amber-200 md:inline-flex"
    >
      <CalculatorIcon className="h-3.5 w-3.5" />
    </button>
  );
}

function SkillSection({
  modes,
  primaryModes,
  hpMultiplier = 500,
  weaponTitle,
}: {
  modes: readonly ConsumerDamageSource[];
  primaryModes: readonly ConsumerDamageSource[];
  hpMultiplier?: number;
  weaponTitle?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const collapsible = modes.length > 3;
  const visible = collapsible && !expanded ? modes.slice(0, 2) : modes;
  const hiddenCount = modes.length - 2;

  useEffect(() => {
    const revealHashTarget = () => {
      const sourceId = decodeURIComponent(window.location.hash.slice(1));
      if (!sourceId.startsWith("damage-source-")) return;
      const targetMode = modes.find(
        (mode) => `damage-source-${mode.id}` === sourceId,
      );
      if (!targetMode) return;
      setExpanded(true);
      window.requestAnimationFrame(() => {
        revealLocatedTarget(sourceId);
      });
    };
    revealHashTarget();
    window.addEventListener("hashchange", revealHashTarget);
    return () => window.removeEventListener("hashchange", revealHashTarget);
  }, [modes]);

  return (
    <div className="mb-3">
      <h2 className="mb-2 text-sm font-semibold text-foreground-muted">
        技能 / 特殊效果
      </h2>
      {visible.map((m) => {
        const base = getResolvedFieldValue(m.damage.base);
        const isVariant = m.section === "variant" && primaryModes.some(
          (primary) => getResolvedFieldValue(primary.damage.base) === base,
        );
        const healthType = getHealthSettlementType(m);
        const isRecovery =
          healthType !== undefined &&
          getHealthSettlementDefinition(healthType).kind === "recovery";
        return (
          <ModeStats
            key={m.id}
            mode={m}
            showName
            compact={isVariant && !isRecovery}
            hpMultiplier={hpMultiplier}
            weaponTitle={weaponTitle}
          />
        );
      })}
      {collapsible && !expanded && (
        <div className="text-center">
          <button
            onClick={() => setExpanded(true)}
            className="text-xs text-foreground-subtle hover:text-foreground-secondary transition-colors"
          >
            展开更多 ({hiddenCount})
          </button>
        </div>
      )}
      {collapsible && expanded && (
        <div className="text-center">
          <button
            onClick={() => setExpanded(false)}
            className="text-xs text-foreground-subtle hover:text-foreground-secondary transition-colors"
          >
            收起
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * 详情页武器卡片 - 完整版
 */
export function WeaponDetailCard() {
  const { weapon, mainSource: mode } = useWeaponDetail();
  const [showReloadDetail, setShowReloadDetail] = useState(false);
  const rarity = getResolvedFieldValue(weapon.rarity);
  const rarityKey = rarity ? RARITY_KEY_MAP[rarity] : "common";
  const rarityStyle = RARITY_CARD_STYLES[rarityKey];

  const element = getResolvedFieldValue(mode?.element ?? weapon.element);
  const elementIcon = element ? ELEMENT_ICONS[element] : undefined;
  const tags = weapon.tags;
  const hpMul = weapon.table === "td" ? 400 : 500;
  const isMelee = isMeleeWeapon(weapon);
  const weaponType = getResolvedFieldValue(weapon.weaponType);
  const scope = getResolvedFieldValue(weapon.scope);
  const fireModes = weapon.damageSources.filter(
    (source) => source.section === "fire_mode",
  );
  const primaryModes = fireModes.length > 0 ? fireModes : mode ? [mode] : [];
  const primaryModeIds = new Set(primaryModes.map((source) => source.id));
  const meleeModes = isMelee
    ? weapon.damageSources.filter(
        (source) =>
          source.section === "melee" || source.section === "variant",
      )
    : [];
  const meleeModeIds = new Set(meleeModes.map((source) => source.id));
  const specialModes = weapon.damageSources.filter(
    (source) =>
      !primaryModeIds.has(source.id) && !meleeModeIds.has(source.id),
  );
  const chargeTime = weapon.activeSkill
    ? getResolvedFieldValue(weapon.activeSkill.chargeTime)
    : undefined;
  const skillDuration = getResolvedFieldValue(weapon.skillDuration);
  const skillBlocking = getResolvedFieldValue(weapon.skillBlocking) === true;
  const showDuration = getResolvedFieldValue(weapon.showDuration) === true;
  const shootingEnergy = getResolvedFieldValue(weapon.shootingEnergy) === true;
  const fullReload = getFullReloadTime(weapon.changeClip);
  const reloadTime = getResolvedFieldValue(weapon.changeClip.timeBase);
  const reloadRecovery = getResolvedFieldValue(
    weapon.changeClip.reloadRecovery,
  );

  const cycleTime =
    chargeTime !== undefined
      ? skillBlocking && skillDuration !== undefined
        ? chargeTime + skillDuration
        : chargeTime
      : null;

  return (
    <div className={`rounded-panel border-2 ${rarityStyle.border} ${rarityStyle.bg} p-6`}>
      {/* 头部 */}
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground-strong">{weapon.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-foreground-muted">
            {weapon.useType && <span>{weapon.useType}</span>}
            {weaponType && (!isMelee || weaponType !== weapon.useType) && (
              <span>· {weaponType}</span>
            )}
            {scope && !isMelee && <span>· {scope}</span>}
            {tags.map((tag) => (
              <span key={tag} className="flex items-center gap-2">
                <span>·</span>
                <span className="rounded-badge bg-surface-active px-2 py-0.5 text-xs text-foreground-secondary">
                  {tag}
                </span>
              </span>
            ))}
          </div>
        </div>
        {elementIcon && (
          <Image
            src={getAssetPath(elementIcon)}
            alt={element ?? ""}
            width={32}
            height={32}
          />
        )}
      </div>

      {/* 武器图片 */}
      <div className="relative mb-6 h-32 w-full">
        <FadeInImage
          src={getAssetPath(`/icons/weapons/normal/${weapon.title}.png`)}
          alt={weapon.title || ""}
          width={320}
          height={160}
          className="mx-auto object-contain"
        />
      </div>

      {/* 射击模式 */}
      {!mode ? (
        <div className="mb-3 border-t border-line pt-4 text-sm text-foreground-subtle">
          不可攻击
        </div>
      ) : isMelee && meleeModes.length > 0 ? (
        <div>
          <MeleeDetailStats sources={meleeModes} hpMultiplier={hpMul} />
          {SHOW_WEAPON_DAMAGE_SOURCE_MULTIPLIERS && (
            <div className="mt-3 space-y-2">
              {meleeModes.map((source) => (
                <div
                  key={source.id}
                  className="scroll-mt-24"
                >
                  <p className="mb-1 text-xs text-foreground-subtle">{source.name}</p>
                  <DamageSourceMultiplierBadges
                    profile={buildDamageProfile(source)}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      ) : primaryModes.length > 1 ? (
        primaryModes.map((m) => (
          <ModeStats
            key={m.id}
            mode={m}
            showName
            hpMultiplier={hpMul}
            weaponTitle={weapon.title}
          />
        ))
      ) : (
        <div className="mb-3">
          <h2
            className={
              "mb-2 text-sm font-semibold " +
              (specialModes.length > 0
                ? "text-foreground-secondary"
                : "text-foreground-muted")
            }
          >
            {primaryModes[0]!.name}
            <ImportToCalculatorButton
              payload={buildCalculatorImport(primaryModes[0]!, hpMul, weapon.title)}
            />
          </h2>
          <ModeStats
            mode={primaryModes[0]!}
            showName={false}
            hpMultiplier={hpMul}
            weaponTitle={weapon.title}
          />
        </div>
      )}

      {/* 技能 / 特殊效果 */}
      {specialModes.length > 0 && (
        <SkillSection
          modes={specialModes}
          primaryModes={primaryModes}
          hpMultiplier={hpMul}
          weaponTitle={weapon.title}
        />
      )}

      {/* 武器衰减 */}
      {!isMelee && mode?.attenuation.status === "applicable" && (
        <div className="mb-4">
          <h2 className="mb-2 text-sm font-semibold text-foreground-muted">武器衰减</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 text-sm">
            <Stat
              label="开始衰减"
              value={formatMeter(mode.attenuation.beginMeters)}
            />
            <Stat
              label="结束衰减"
              value={formatMeter(mode.attenuation.endMeters)}
            />
            <Stat
              label="衰减上限"
              value={formatAttenuationLimit(mode.attenuation.minScale)}
            />
          </div>
        </div>
      )}

      {/* 武器属性 */}
      {(!isMelee ||
        chargeTime !== undefined ||
        shootingEnergy ||
        skillDuration !== undefined) && (
        <div className="mb-4">
          <h2 className="mb-2 text-sm font-semibold text-foreground-muted">武器属性</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 text-sm">
          {!isMelee && <Stat label="弹夹" value={formatValue(getResolvedFieldValue(weapon.magazine))} />}
          {!isMelee && <Stat label="总弹量" value={formatValue(getResolvedFieldValue(weapon.totalAmmo))} />}
          {!isMelee && <Stat label="精准度" value={formatValue(getResolvedFieldValue(weapon.accuracy))} />}
          {!isMelee && <Stat label="稳定度" value={formatValue(getResolvedFieldValue(weapon.stability))} />}
          {!isMelee && showReloadDetail && reloadTime !== undefined ? (
            <>
              <div className="flex justify-between gap-1 text-sm">
                <span className="text-foreground-subtle shrink-0">换弹动画</span>
                <span className="text-foreground-strong text-right">
                  {reloadTime.toFixed(2)}s
                </span>
              </div>
              <div className="flex justify-between gap-1 text-sm">
                <span className="text-foreground-subtle shrink-0">换弹后摇</span>
                <span className="text-foreground-strong text-right">
                  {(reloadRecovery ?? 0).toFixed(2)}s
                </span>
              </div>
            </>
          ) : !isMelee ? (
            <Stat
              label="完整换弹"
              value={
                fullReload === undefined
                  ? "-"
                  : `${(Math.ceil(fullReload * 100) / 100).toFixed(2)}s`
              }
            />
          ) : null}
          {!isMelee && (
            <div
              className="flex justify-between gap-1 text-sm cursor-pointer"
              onClick={() => setShowReloadDetail(!showReloadDetail)}
            >
              <span className="text-foreground-subtle shrink-0">
                换弹详情 {showReloadDetail ? "▴" : "▸"}
              </span>
              <span className="text-foreground-strong text-right">&nbsp;</span>
            </div>
          )}
          <Stat
            label="技能冷却"
            value={chargeTime !== undefined ? `${chargeTime}s` : "-"}
          />
          {shootingEnergy && (
            <Stat
              label="射击耗能"
              value={getResolvedFieldValue(weapon.shootingEnergyCount) !== undefined ? `${getResolvedFieldValue(weapon.shootingEnergyCount)}次` : "-"}
            />
          )}
          {showDuration && (
            <Stat
              label="持续时间"
              value={skillDuration !== undefined ? `${skillDuration}s` : "-"}
            />
          )}
          {showDuration && (
            <Stat
              label="周期时长"
              value={cycleTime != null ? `${cycleTime}s` : "-"}
            />
          )}
          </div>
        </div>
      )}

    </div>
  );
}
