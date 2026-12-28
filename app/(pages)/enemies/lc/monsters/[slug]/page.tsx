import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { MDXRemote } from "next-mdx-remote/rsc";
import { HunterMonsterDetail } from "@/components/EnemyDetail";
import { getHunterMonsters } from "@/lib/hunter-monsters";
import { getMDXDetail } from "@/lib/mdx";

export function generateStaticParams() {
  return getHunterMonsters().map(monster => ({ slug: monster.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const monster = getHunterMonsters().find(item => item.slug === decodeURIComponent(slug));
  if (!monster) notFound();
  return { title: monster.title, description: monster.description, alternates: { canonical: `/enemies/lc/monsters/${monster.slug}` } };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const monster = getHunterMonsters().find(item => item.slug === decodeURIComponent(slug));
  if (!monster) notFound();
  const { content } = getMDXDetail("enemies/lc/monsters", monster.slug);
  const notes = content.replace(/^\s*血量按地图、难度与区域分别列出。/, "").trim();
  return <HunterMonsterDetail monster={monster}>{notes && <MDXRemote source={notes} />}</HunterMonsterDetail>;
}
