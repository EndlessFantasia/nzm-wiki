"use client";

import Link from "next/link";
import { setSiteNavigationHash } from "@/lib/site-navigation";
import { action, idle, active } from "./TrapControls";

const modules = [
  { id: "traps", label: "塔防陷阱", href: "/tower-defense#traps" },
  { id: "enemies", label: "塔防敌人", href: "/tower-defense#enemies" },
  { id: "tech", label: "挑战科技", href: "/tower-defense/tech" },
  { id: "compare", label: "DPS 对比", href: "/tower-defense/compare" },
] as const;

export function TowerNav({ current, switchPanels = false }: { current: typeof modules[number]["id"]; switchPanels?: boolean }) {
  return (
    <nav aria-label="塔防图鉴模块" className="mb-6 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {modules.map(({ id, label, href }) => {
        const className = `${action} min-h-11 px-4 sm:text-base ${id === current ? active : idle}`;
        return switchPanels && (id === "traps" || id === "enemies")
          ? <button key={id} type="button" className={className} aria-pressed={id === current}
              aria-controls={`tower-${id}`} onClick={() => setSiteNavigationHash(`#${id}`)}>{label}</button>
          : <Link key={id} className={className} href={href} aria-current={id === current ? "page" : undefined}>{label}</Link>;
      })}
    </nav>
  );
}
