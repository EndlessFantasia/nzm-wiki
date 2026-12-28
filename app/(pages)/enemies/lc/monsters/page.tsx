import type { Metadata } from "next";
import { EnemyCatalog } from "@/components/EnemyCatalog";
import { getHunterMonsters } from "@/lib/hunter-monsters";

export const metadata: Metadata = {
  title: "猎场怪物图鉴",
  description: "逆战未来猎场普通怪物、队长与精英档案，按地图、难度和区域查询血量。",
  alternates: { canonical: "/enemies/lc/monsters" },
};

export default function Page() {
  return <EnemyCatalog scope="monsters" monsters={getHunterMonsters()} />;
}
