import { getMDXList, getMDXDetail } from "@/lib/mdx";
import { getTrapBySlug } from "@/lib/traps";
import { itemHref } from "@/lib/collection-catalog";
import { getAssetPath } from "@/lib/path";
import Link from "next/link";
import { FadeInImage } from "@/components/FadeInImage";
import { SkinList } from "@/components/SkinList";
import trapSkins from "@/data/collections/trap-skins.json";
import { TrapDetailCard } from "@/components/TrapCard";
import { MDXRemote } from "next-mdx-remote/rsc";
import { mdxComponents } from "@/lib/mdx-components";
import { mdxOptions } from "@/lib/mdx-options";
import type { Metadata } from "next";

export async function generateStaticParams() {
  const items = getMDXList("traps");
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
  const { metadata } = getMDXDetail("traps", slug);
  const title = metadata.title || slug;
  return {
    title,
    description: `${title} — 逆战未来陷阱详情`,
    alternates: { canonical: `/traps/${slug}` },
  };
}

export default async function TrapDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const trap = await getTrapBySlug(slug);

  if (!trap) {
    return (
      <div className="mx-auto max-w-3xl py-6 sm:p-10">
        <p className="text-foreground-subtle">陷阱不存在</p>
      </div>
    );
  }

  const { content } = getMDXDetail("traps", slug);
  const skins = trapSkins.filter(skin => skin.trap === trap.slug);

  return (
    <div className="mx-auto max-w-3xl py-6 sm:p-10">
      <TrapDetailCard trap={trap} />

      {skins.length > 0 && (
        <section aria-labelledby="trap-skins" className="mt-6 space-y-3 text-sm">
          <div className="flex items-center gap-4">
            <h2 id="trap-skins" className="font-semibold text-foreground-secondary">涂装
              <span className="ml-2 text-xs font-normal text-foreground-muted">{skins.length} 款</span>
            </h2>
            <Link href="/traps/skins" className="text-accent-prose hover:underline focus-visible:underline focus-visible:outline-none">全部陷阱涂装 →</Link>
          </div>
          <SkinList>
            {skins.map(skin => (
              <li id={`trap-skin-${skin.id}`} key={skin.id} className="scroll-mt-24 rounded-card">
                <Link href={itemHref("trapSkins", skin.id)}
                  className="flex h-full flex-col items-center gap-1 rounded-card border border-line bg-surface-2 p-2 text-center text-xs text-foreground-secondary hover:border-line-strong hover:bg-surface-3 focus-visible:underline focus-visible:outline-none">
                  <FadeInImage src={getAssetPath(skin.image)} alt="" width={96} height={96} className="size-20 object-contain sm:size-24" />
                  <span className="text-balance">{skin.name}</span>
                </Link>
              </li>
            ))}
          </SkinList>
        </section>
      )}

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
