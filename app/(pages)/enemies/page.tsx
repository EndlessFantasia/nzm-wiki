import type { Metadata } from "next";
import { EnemyCatalog } from "@/components/EnemyCatalog";
import { getAllBosses } from "@/lib/bosses";
import { getHunterMonsters } from "@/lib/hunter-monsters";
import { getAllTDEnemies, tdEnemyToEnemy } from "@/lib/td-enemies";

export const metadata: Metadata = {
  title: "敌人图鉴",
  description: "逆战未来全部敌人图鉴，按地图、区域、类型查询猎场首领、队长、精英、普通怪物与塔防敌人，对照各难度血量。",
  alternates: { canonical: "/enemies" },
};

export default async function EnemiesPage() {
  const [bosses, enemies] = await Promise.all([getAllBosses(), getAllTDEnemies()]);
  return <EnemyCatalog scope="all" bosses={bosses} monsters={getHunterMonsters()} tower={enemies.map(tdEnemyToEnemy)} />;
}
