"use client";

import { useState } from "react";
import { CatalogLink } from "@/components/CatalogLink";
import { FadeInImage } from "@/components/FadeInImage";
import type { Trap } from "@/types";
import { getAssetPath } from "@/lib/path";

export function TrapImage({ name, size = 128, className }: { name: string; size?: number; className?: string }) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div
        className={`flex items-center justify-center bg-surface-3 text-foreground-subtle ${className ?? ""}`}
        style={className ? undefined : { width: size, height: size }}
      >
        暂无图片
      </div>
    );
  }

  return (
    <FadeInImage
      src={getAssetPath(`/icons/traps/${name}.png`)}
      alt={name}
      width={192}
      height={192}
      className={`object-contain ${className ?? ""}`}
      style={className ? undefined : { width: size, height: size }}
      onError={() => setHasError(true)}
    />
  );
}

export function TrapCard({ trap }: { trap: Trap }) {
  return (
    <CatalogLink href={`/traps/${encodeURIComponent(trap.slug)}`}
      className="catalog-card group block min-w-0 focus-visible:underline focus-visible:outline-none">
      <div className="catalog-card-frame h-full rounded-card border border-line bg-surface-2 p-3 hover:border-line-strong sm:p-4">
        <div className="flex items-center justify-between gap-1 text-xs text-foreground-muted">
          <span>{trap.position}</span>
          <span className="tabular-nums">{trap.area.replace("x", " × ")}</span>
        </div>
        <TrapImage name={trap.title} className="mx-auto my-2 size-24 sm:size-28" />
        <h3 className="text-center text-base font-semibold text-foreground-strong sm:text-lg">{trap.title}</h3>
        <div className="mt-3 flex items-center justify-between gap-1 border-t border-line-subtle pt-2 text-xs sm:text-sm">
          <span className="text-foreground-secondary">{trap.profile?.role ?? trap.tag}</span>
          <span className="tabular-nums text-accent">{trap.price} 金币</span>
        </div>
      </div>
    </CatalogLink>
  );
}
