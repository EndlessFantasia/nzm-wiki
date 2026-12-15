import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { getActivePreview } from "@/lib/content-preview";
import { toWeaponCatalogEntry } from "@/lib/weapon-consumers";
import { getAllResolvedWeapons } from "@/lib/weapons";
import WeaponsClient from "./client";

export const metadata: Metadata = {
  title: "武器图鉴",
  description: "逆战未来僵尸猎场与塔防武器图鉴，按模式、类型、稀有度和元素筛选武器。",
  alternates: { canonical: "/weapons" },
};

export default async function WeaponsPage() {
  const [lcResolved, tdResolved] = await Promise.all([
    getAllResolvedWeapons("lc"),
    getAllResolvedWeapons("td"),
  ]);
  const lcWeapons = lcResolved.map(toWeaponCatalogEntry);
  const tdWeapons = tdResolved.map(toWeaponCatalogEntry);

  return (
    <Suspense>
      {getActivePreview() && <Link href="/preview#weapons" className="mb-5 inline-flex min-h-11 items-center text-sm text-amber-300 hover:underline focus-visible:underline focus-visible:outline-none">{getActivePreview()!.label} · 新武器与平衡调整 →</Link>}
      <WeaponsClient weapons={lcWeapons} tdWeapons={tdWeapons} />
    </Suspense>
  );
}
