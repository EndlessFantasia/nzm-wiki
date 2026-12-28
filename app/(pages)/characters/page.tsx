import type { Metadata } from "next";
import { CollectionCatalog } from "@/components/CollectionCatalog";
import { getCollections } from "@/lib/collection-data";

export const metadata: Metadata = {
  title: "角色图鉴",
  description: "查看逆战未来角色及其外观、品质、获取途径和背景故事，按角色与系列筛选。",
  alternates: { canonical: "/characters" },
};

export default async function Page() {
  const { characters } = await getCollections();
  return <CollectionCatalog kind="characters" items={characters} />;
}
