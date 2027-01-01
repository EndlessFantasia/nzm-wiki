import type { Metadata } from "next";
import { TIME_HUNT_MAPS, TIME_HUNT_ROTATION, TIME_HUNT_SKILLS, TIME_HUNT_TREASURES } from "@/lib/time-hunt";
import TimeHuntCatalog from "./client";

export const metadata: Metadata = {
  title: "时空追猎图鉴",
  description: `逆战未来时空追猎图鉴，查看 ${TIME_HUNT_SKILLS.length} 种战术支援的效果、冷却和金币花费，对比 ${TIME_HUNT_TREASURES.length} 种宝藏的品质加成，查询地图任务、难度词缀和掉落。`,
  alternates: { canonical: "/time-hunt" },
};

export default function TimeHuntPage() {
  return <TimeHuntCatalog skills={TIME_HUNT_SKILLS} treasures={TIME_HUNT_TREASURES} maps={TIME_HUNT_MAPS} rotation={TIME_HUNT_ROTATION} />;
}
