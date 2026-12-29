"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useEnemyQuery } from "@/hooks/useEnemyQuery";
import { canReturnToCatalog } from "@/lib/catalog-navigation";
import { useBossDifficulty } from "@/components/BossDifficultyProvider";

const sections = [
  { id: "all", title: "全部敌人", short: "全部", href: "/enemies" },
  { id: "bosses", title: "猎场首领", short: "首领", href: "/bosses" },
  { id: "monsters", title: "猎场怪物", short: "怪物", href: "/enemies/lc/monsters" },
  { id: "td", title: "塔防敌人", short: "塔防", href: "/enemies/td" },
  { id: "shooting-range", title: "靶场", short: "靶场", href: "/enemies/lc/shooting-range" },
] as const;

export type EnemyCatalogSection = typeof sections[number]["id"];

export function EnemyBackLink({ section }: { section: "bosses" | "monsters" | "td" }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useEnemyQuery();
  const source = params.get("from");
  const tower = section === "td" && source === "tower";
  const destination = sections.find(item => item.id === (source === "all" ? "all" : section))!;
  params.delete("from");
  const href = tower ? "/tower-defense#enemies" : destination.href + (params.size ? `?${params}` : "");
  return (
    <Link href={href}
      className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm text-foreground-muted hover:text-foreground-strong focus-visible:underline focus-visible:underline-offset-4 focus-visible:outline-none"
      onClick={event => {
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && canReturnToCatalog(pathname)) {
          event.preventDefault();
          router.back();
        }
      }}>
      <ArrowLeft aria-hidden size={16} />返回{tower ? "塔防图鉴" : destination.title}
    </Link>
  );
}

export function EnemyCatalogNav({ active, children }: { active: EnemyCatalogSection; children?: ReactNode }) {
  const { withDifficulty } = useBossDifficulty();
  return (
    <header className={`mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 ${children ? "@max-[38rem]:gap-x-3" : "sm:mb-6"}`}>
      <h1 className="text-2xl font-bold text-foreground-strong sm:text-3xl">敌人图鉴</h1>
      <nav aria-label="敌人图鉴模块" className={`flex gap-1.5 text-sm max-sm:w-full sm:gap-2 ${children ? "@max-[54rem]:order-last @max-[54rem]:w-full" : ""}`}>
        {sections.map(item => (
          <Link key={item.id} aria-label={item.title}
            href={item.id === "td" || item.id === "shooting-range" ? item.href : withDifficulty(item.href)}
            aria-current={active === item.id ? "page" : undefined}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border px-2 focus-visible:underline focus-visible:underline-offset-4 focus-visible:outline-none max-sm:flex-1 sm:px-3 ${active === item.id
              ? "border-line-active bg-surface-active font-medium text-foreground-strong"
              : "border-line bg-surface-3 text-foreground-secondary hover:border-line-strong hover:text-foreground-strong"}`}>
            <span className="sm:hidden">{item.short}</span><span className="hidden sm:inline">{item.title}</span>
          </Link>
        ))}
      </nav>
      {children}
    </header>
  );
}
