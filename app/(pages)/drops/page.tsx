import type { Metadata } from "next";
import { CollectionCatalog } from "@/components/CollectionCatalog";
import { getCollections } from "@/lib/collection-data";

export const metadata: Metadata = {
  title: "掉落物图鉴",
  description: "按地图查询逆战未来收藏掉落物，筛选物品类型和品质，反查物品的获取地点与条件。",
  alternates: { canonical: "/drops" },
};

export default async function Page() {
  const { drops } = await getCollections();
  return <CollectionCatalog kind="drops" items={drops} />;
}
