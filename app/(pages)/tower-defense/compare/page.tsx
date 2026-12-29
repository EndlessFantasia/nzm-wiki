import type { Metadata } from "next";
import { TowerNav } from "@/components/traps/TowerNav";
import { trapTechTree } from "@/lib/trap-tech-data";
import { getAllTraps } from "@/lib/traps";
import TrapComparison from "./comparison";

export const metadata: Metadata = {
  title: "陷阱 DPS 对比",
  description: "对比各等级塔防陷阱的伤害、攻击周期、每秒输出和金币效率。可套用挑战科技，调整命中与供弹条件。",
  alternates: { canonical: "/tower-defense/compare" },
};

export default async function ComparisonPage() {
  return (
    <>
      <h1 className="mb-5 text-3xl font-bold text-foreground-strong">陷阱 DPS 对比</h1>
      <TowerNav current="compare" />
      <TrapComparison traps={await getAllTraps()} tree={trapTechTree} />
    </>
  );
}
