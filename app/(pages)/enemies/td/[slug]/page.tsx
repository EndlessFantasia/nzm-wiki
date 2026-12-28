import { notFound } from "next/navigation";
import { getMDXList, getMDXDetail } from "@/lib/mdx";
import { getTDEnemyBySlug, tdEnemyToEnemy } from "@/lib/td-enemies";
import { TowerEnemyDetail } from "@/components/EnemyDetail";
import { MDXRemote } from "next-mdx-remote/rsc";
import { mdxComponents } from "@/lib/mdx-components";
import { mdxOptions } from "@/lib/mdx-options";
import type { Metadata } from "next";

export async function generateStaticParams() {
  const items = getMDXList("enemies/td");
  return items.map((item) => ({
    slug: item.slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const enemy = await getTDEnemyBySlug(slug);
  if (!enemy) notFound();
  return {
    title: enemy.title,
    description: enemy.description || `逆战未来塔防敌人${enemy.title}的血量、属性与出现地图。`,
    alternates: { canonical: `/enemies/td/${enemy.slug}` },
  };
}

export default async function TDEnemyDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const enemy = await getTDEnemyBySlug(slug);
  if (!enemy) notFound();
  const { content } = getMDXDetail("enemies/td", enemy.slug);

  return (
    <div className="mx-auto max-w-4xl">
      <TowerEnemyDetail enemy={tdEnemyToEnemy(enemy)} />

      {content.trim() && (
        <article className="prose prose-lg prose-invert mt-8 max-w-none">
          <MDXRemote
            source={content}
            components={mdxComponents}
            options={mdxOptions}
          />
        </article>
      )}
    </div>
  );
}
