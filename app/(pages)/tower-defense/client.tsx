"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { restoreCatalogNavigation } from "@/lib/catalog-navigation";
import { setSiteNavigationHash, subscribeSiteNavigation } from "@/lib/site-navigation";

type TowerDefenseModule = "traps" | "enemies";

const MODULES: readonly { id: TowerDefenseModule; label: string }[] = [
  { id: "traps", label: "塔防陷阱" },
  { id: "enemies", label: "塔防敌人" },
];

function getModuleFromHash(): TowerDefenseModule {
  return window.location.hash === "#enemies" ? "enemies" : "traps";
}

export default function TowerDefensePageClient({
  trapsPanel,
  enemiesPanel,
}: {
  trapsPanel: ReactNode;
  enemiesPanel: ReactNode;
}) {
  const activeModule = useSyncExternalStore(subscribeSiteNavigation, getModuleFromHash, () => "traps");

  useEffect(() => {
    restoreCatalogNavigation();
  }, []);

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-3xl font-bold text-foreground-strong">塔防图鉴</h1>
        {activeModule === "traps" && (
          <p className="w-fit bg-blue-500/20 px-3 py-2 text-sm font-medium text-blue-100">
            TODO：重做陷阱详情页
          </p>
        )}
      </div>

      <nav aria-label="塔防图鉴模块" className="mb-6 flex flex-wrap items-center gap-2">
        {MODULES.map((module) => {
          const active = activeModule === module.id;

          return (
            <button
              key={module.id}
              type="button"
              aria-pressed={active}
              aria-controls={`tower-${module.id}`}
              onClick={() => setSiteNavigationHash(`#${module.id}`)}
              className={`min-h-11 touch-manipulation rounded-control border px-4 py-2 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:underline focus-visible:underline-offset-4 ${
                active
                  ? "border-line-active bg-surface-active text-foreground-strong"
                  : "border-line bg-surface-3 text-foreground-secondary hover:border-line-strong hover:bg-surface-active hover:text-foreground-strong"
              }`}
            >
              {module.label}
            </button>
          );
        })}
      </nav>

      {/* hash 选择标签，面板的 id 要与它分开，避免浏览器跳过标题和切换按钮。 */}
      <section
        id="tower-traps"
        aria-label="塔防陷阱"
        hidden={activeModule !== "traps"}
      >
        <h2 className="sr-only">塔防陷阱</h2>
        {trapsPanel}
      </section>

      <section
        id="tower-enemies"
        aria-label="塔防敌人"
        hidden={activeModule !== "enemies"}
      >
        <h2 className="sr-only">塔防敌人</h2>
        {enemiesPanel}
      </section>
    </>
  );
}
