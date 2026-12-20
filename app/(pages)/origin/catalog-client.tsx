"use client";

import { useState, useSyncExternalStore } from "react";
import type { OriginAffixCatalog } from "@/lib/origin-affixes";
import type { OriginRuneCatalog } from "@/lib/origin-runes";
import type { OriginTalentCatalog, OriginTalentUnlockedRune } from "@/lib/origin-talents";
import OriginAffixesClient from "./affixes-client";
import OriginRunesClient from "./client";
import OriginTalentsClient from "./talents-client";

function activeModule(hash: string) {
  if (hash.startsWith("#talent")) return "talents";
  if (hash.startsWith("#affix")) return "affixes";
  return "runes";
}

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

export default function OriginCatalogClient({ runes, affixes, talents, unlockedRunes }: {
  runes: OriginRuneCatalog;
  affixes: OriginAffixCatalog;
  talents: OriginTalentCatalog;
  unlockedRunes: Record<string, OriginTalentUnlockedRune[]>;
}) {
  const active = useSyncExternalStore(subscribe, () => activeModule(window.location.hash), () => "runes");
  const [showOperation, setShowOperation] = useState(false);

  return <>
    <nav aria-label="原点图鉴模块" className="mb-6 flex flex-wrap items-center gap-2">
      {([
        { id: "runes", label: "强化图鉴" },
        { id: "weapons", label: "武器图鉴", disabled: true },
        { id: "affixes", label: "词条图鉴" },
        { id: "talents", label: "原点天赋" },
      ] as const).map((item) => "disabled" in item ?
        <button key={item.id} type="button" disabled title="暂未开放"
          className="min-h-11 cursor-not-allowed rounded-control border border-line bg-surface-3 px-4 py-2 text-base font-semibold text-foreground-subtle">
          {item.label}
        </button> :
        <a key={item.id} href={`#${item.id}`} aria-current={active === item.id ? "page" : undefined}
          className={`flex min-h-11 touch-manipulation items-center rounded-control border px-4 py-2 text-base font-semibold transition-colors outline-none focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4 ${active === item.id
            ? "border-line-active bg-surface-active text-foreground-strong"
            : "border-line bg-surface-3 text-foreground-secondary hover:border-line-strong hover:bg-surface-hover hover:text-foreground-strong"}`}>
          {item.label}
        </a>)}
    </nav>
    {active === "talents" ? <OriginTalentsClient catalog={talents} unlockedRunes={unlockedRunes} showOperation={showOperation} /> :
      active === "affixes" ? <OriginAffixesClient catalog={affixes} showOperation={showOperation} /> :
        <OriginRunesClient catalog={runes} showOperation={showOperation} onShowOperationChange={setShowOperation} />}
  </>;
}
