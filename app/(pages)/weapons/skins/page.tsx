import type { Metadata } from "next";
import { CollectionCatalog } from "@/components/CollectionCatalog";
import { getCollections } from "@/lib/collection-data";

export const metadata: Metadata = {
  title: "武器涂装图鉴",
  description: "按武器、涂装、系列与获取途径查询逆战未来武器外观，对照原皮并跳转武器详情。",
  alternates: { canonical: "/weapons/skins" },
};

export default async function Page() {
  const { skins } = await getCollections();
  return <CollectionCatalog kind="skins" items={skins} />;
}
