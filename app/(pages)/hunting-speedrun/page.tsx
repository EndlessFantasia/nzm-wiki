import type { Metadata } from "next";
import { MultiplierSourceBadges } from "@/components/MultiplierBadges";
import { ALL_SPEEDRUN_CARDS, HUNTING_SPEEDRUN_CARDS, HUNTING_SPEEDRUN_SEASON, HUNTING_SPEEDRUN_TACTICAL_PROPS } from "@/lib/hunting-speedrun";
import SpeedrunCatalog from "./client";

export const metadata: Metadata = {
  title: "猎场竞速图鉴",
  description: `逆战未来猎场竞速图鉴，收录 ${HUNTING_SPEEDRUN_SEASON.season} 的 ${HUNTING_SPEEDRUN_CARDS.length} 张卡片和 ${HUNTING_SPEEDRUN_TACTICAL_PROPS.length} 件战术道具，可查卡片效果、各地图道具权重和段位积分。`,
  alternates: { canonical: "/hunting-speedrun" },
};

export default function SpeedrunPage() {
  const badges = Object.fromEntries(ALL_SPEEDRUN_CARDS.map(card => [
    card.slug, <MultiplierSourceBadges key={card.slug} source={{ type: "card", slug: card.slug }} variant="catalog-compact" />,
  ]));
  return <SpeedrunCatalog badges={badges} />;
}
