import { CardDetailPage } from "@/components/CardDetailPage";
import { getMDXList, getMDXDetail } from "@/lib/mdx";
import type { Metadata } from "next";

export async function generateStaticParams() {
  const items = getMDXList("cards");
  return items.map((item) => ({
    slug: item.slug.split("/"),
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const slugPath = slug.map(decodeURIComponent).join("/");
  const { metadata } = getMDXDetail("cards", slugPath);
  const title = metadata.title || slugPath;
  return {
    title,
    description: `猎场竞速 · ${title}｜${metadata.effect || "逆战未来卡片详情"}`,
    alternates: { canonical: `/cards/${slugPath}` },
  };
}

export default async function CardPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const slugPath = slug.map(decodeURIComponent).join("/");
  return <CardDetailPage slug={slugPath} />;
}
