"use client";

import { useState } from "react";
import Image from "next/image";
import { CatalogLink } from "@/components/CatalogLink";
import type { Enemy, EnemyType } from "@/types";
import { getAssetPath } from "@/lib/path";
import { ENEMY_CARD_STYLES, ENEMY_GLOW_COLOR } from "@/constants/common";

// ============================================================
// EnemyImage — 统一图片组件
// ============================================================

function EnemyImage({
  imageName,
  alt,
  iconPrefix,
  type,
  className,
}: {
  imageName: string;
  alt: string;
  iconPrefix: string;
  type: EnemyType;
  className?: string;
}) {
  const [hasError, setHasError] = useState(false);
  const glowColor = ENEMY_GLOW_COLOR[type];

  if (hasError) {
    return (
      <div
        className={`flex items-center justify-center bg-surface-3 text-[10px] text-foreground-faint ${className ?? ""}`}
      >
        No IMG
      </div>
    );
  }

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${className ?? ""}`}
    >
      <div
        className={`absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] ${glowColor} to-transparent opacity-40`}
      />
      <Image
        src={getAssetPath(`/icons/enemies/${iconPrefix}/${imageName}.png`)}
        alt={alt}
        width={256}
        height={256}
        className="not-prose h-full w-full object-cover"
        onError={() => setHasError(true)}
      />
    </div>
  );
}

// ============================================================
// EnemyCard — 列表卡片（BossCard 风格）
// ============================================================

export function EnemyCard({ enemy }: { enemy: Enemy }) {
  const style = ENEMY_CARD_STYLES[enemy.type];
  const maps = enemy.map
    ? Array.isArray(enemy.map)
      ? enemy.map
      : [enemy.map]
    : [];
  const mapLabel = maps.join(" / ");
  const hasValue = (v: number | string | undefined) =>
    v !== undefined && v !== null && v !== "";

  return (
    <CatalogLink
      href={`${enemy.linkPrefix}/${encodeURIComponent(enemy.slug)}`}
      className="group block no-underline"
    >
      <div
        className={`not-prose relative flex h-32 w-full overflow-hidden rounded-card border ${style.border} ${style.bg} transition-all duration-300 ${style.hoverBorder} ${style.hoverBg} ${style.hoverShadow}`}
      >
        {/* 左侧图片区域 */}
        <div className={`w-32 shrink-0 border-r ${style.divider} bg-surface-inset/50`}>
          <EnemyImage
            imageName={enemy.slug}
            alt={enemy.title}
            iconPrefix={enemy.iconPrefix}
            type={enemy.type}
          />
        </div>

        {/* 右侧信息区域 */}
        <div className="flex flex-1 flex-col justify-center px-5 py-2 min-w-0">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div className="w-fit min-w-0">
              <h3
                className={`truncate text-lg font-bold text-foreground-strong transition-colors ${style.hoverText}`}
              >
                {enemy.title}
              </h3>
              <div
                className="mt-1.5 h-0.5 w-full rounded-full"
                style={{
                  backgroundColor:
                    enemy.type === "boss"
                      ? "#d1ac69"
                      : enemy.type === "elite"
                        ? "#a65aae"
                        : "#9ca3af",
                  opacity: 0.6,
                }}
              />
            </div>
            {mapLabel && (
              <span
                title={mapLabel}
                className={`max-w-24 shrink truncate self-center rounded-badge border border-[#d1ac69]/20 bg-[#d1ac69]/10 px-1.5 py-0.5 text-[10px] ${style.text} opacity-70`}
              >
                {mapLabel}
              </span>
            )}
          </div>

          <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1 text-sm">
            {hasValue(enemy.hp) && (
              <>
                <span className="text-xs font-medium text-foreground-subtle">血量</span>
                <span
                  className={`font-mono ${style.text} overflow-hidden text-ellipsis whitespace-nowrap text-base tabular-nums tracking-wide`}
                >
                  {enemy.hp}
                </span>
              </>
            )}
            {hasValue(enemy.attack) && (
              <>
                <span className="text-xs font-medium text-foreground-subtle">
                  攻击力
                </span>
                <span className="font-mono overflow-hidden text-ellipsis whitespace-nowrap text-base tabular-nums tracking-wide text-foreground-secondary">
                  {enemy.attack}
                </span>
              </>
            )}
          </div>
        </div>

        {/* 右上角三角装饰 */}
        {enemy.type !== "normal" && (
          <div className="absolute top-0 right-0 p-1 opacity-50">
            <svg width="12" height="12" viewBox="0 0 10 10" fill="none">
              <path
                d="M0 0H10V10L0 0Z"
                fill={enemy.type === "boss" ? "#d1ac69" : "#a65aae"}
              />
            </svg>
          </div>
        )}
      </div>
    </CatalogLink>
  );
}

// ============================================================
// EnemyCardGrid — 网格容器
// ============================================================

export function EnemyCardGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="not-prose mx-auto grid max-w-4xl grid-cols-1 gap-4 lg:grid-cols-2">
      {children}
    </div>
  );
}
