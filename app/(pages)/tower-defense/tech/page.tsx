import type { Metadata } from "next";
import { TowerNav } from "@/components/traps/TowerNav";
import { trapTechTree } from "@/lib/trap-tech-data";
import { getAllTraps } from "@/lib/traps";
import TechPlanner from "./planner";

export const metadata: Metadata = {
  title: "塔防挑战科技树",
  description: "模拟通用、主力、辅助三路塔防科技加点，查看前置节点、科技值消耗、适用陷阱及伤害变化。",
  alternates: { canonical: "/tower-defense/tech" },
};

export default async function TechnologyPage() {
  const traps = (await getAllTraps()).flatMap(t => t.profile
    ? [{ id: t.profile.tower, name: t.title, slug: t.slug, position: t.position, area: t.area }] : []);
  return (
    <>
      <h1 className="mb-5 text-3xl font-bold text-foreground-strong">塔防挑战科技树</h1>
      <TowerNav current="tech" />
      <TechPlanner tree={trapTechTree} traps={traps} />
    </>
  );
}
