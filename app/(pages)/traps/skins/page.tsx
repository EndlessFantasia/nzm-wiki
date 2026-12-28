import type { Metadata } from "next";
import { CollectionCatalog } from "@/components/CollectionCatalog";
import { getCollections } from "@/lib/collection-data";

export const metadata: Metadata = {
  title: "陷阱涂装图鉴",
  description: "按塔防陷阱、涂装系列与获取途径查询逆战未来陷阱外观，对照原皮并查看掉落地图。",
  alternates: { canonical: "/traps/skins" },
};

export default async function Page() {
  const { trapSkins } = await getCollections();
  return <CollectionCatalog kind="trapSkins" items={trapSkins} />;
}
