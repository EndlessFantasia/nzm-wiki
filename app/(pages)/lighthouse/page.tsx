import type { Metadata } from "next";
import { getLighthouseCatalog } from "@/lib/lighthouse";
import CardCatalogClient from "../overlimit/client";

export const metadata: Metadata = {
  title: "灯塔保卫战图鉴",
  description: "逆战未来灵笼灯塔保卫战图鉴，收录专属卡池、卡片效果与羁绊搭配。以正式上线为准。",
  alternates: { canonical: "/lighthouse" },
};

export default function LighthousePage() {
  const catalog = getLighthouseCatalog();
  const exclusive = new Set(catalog.newCardIds);
  return <CardCatalogClient title="灯塔保卫战图鉴"
    subtitle="最终以正式上线为准。"
    season={catalog.season} initialCards={catalog.cards} bondCatalog={catalog.bonds}
    levelCatalog={null} mapRotation={null} basePath="/lighthouse" sourceMode="lighthouse" sourceSeason={catalog.season.id}
    existingCardIds={catalog.cards.filter(card => !exclusive.has(card.id)).map(card => card.id)} />;
}
