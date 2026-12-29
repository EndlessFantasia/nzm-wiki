"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { restoreCatalogNavigation } from "@/lib/catalog-navigation";
import { TowerNav } from "@/components/traps/TowerNav";
import { subscribeSiteNavigation } from "@/lib/site-navigation";

type TowerDefenseModule = "traps" | "enemies";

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
  const activeModule = useSyncExternalStore<TowerDefenseModule>(subscribeSiteNavigation, getModuleFromHash, () => "traps");

  useEffect(() => {
    restoreCatalogNavigation();
  }, []);

  return (
    <>
      <h1 className="mb-5 text-3xl font-bold text-foreground-strong">塔防图鉴</h1>
      <TowerNav current={activeModule} switchPanels />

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
