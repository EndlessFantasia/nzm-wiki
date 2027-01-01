import Image from "next/image";
import { ArrowLeft, ShieldAlert, Sparkles, Tag } from "lucide-react";
import { MDXRemote } from "next-mdx-remote/rsc";
import { CatalogBackLink } from "@/components/CatalogLink";
import { MultiplierBadges } from "@/components/MultiplierBadges";
import { TableOfContents } from "@/components/TableOfContents";
import { getMDXDetail } from "@/lib/mdx";
import { mdxComponents } from "@/lib/mdx-components";
import { mdxOptions } from "@/lib/mdx-options";
import { getProviderRelationsForSource } from "@/lib/multiplier-data";
import { ALL_SPEEDRUN_CARDS, HUNTING_SPEEDRUN_SEASON } from "@/lib/hunting-speedrun";
import { getAssetPath } from "@/lib/path";

const TYPE_DETAILS = {
  buff: {
    label: "增益卡片",
    Icon: Sparkles,
    className: "border-amber-400/40 bg-amber-400/10 text-amber-200",
  },
  debuff: {
    label: "减益卡片",
    Icon: ShieldAlert,
    className: "border-rose-400/40 bg-rose-400/10 text-rose-200",
  },
} as const;

export async function CardDetailPage({ slug }: { slug: string }) {
  const { content, metadata } = getMDXDetail("cards", slug);
  const title = String(metadata.title ?? slug);
  const icon = String(metadata.icon ?? "");
  const effect = String(metadata.effect ?? "");
  const type = metadata.type === "debuff" ? "debuff" : "buff";
  const tag = typeof metadata.tag === "string" ? metadata.tag : undefined;
  const typeDetails = TYPE_DETAILS[type];
  const card = ALL_SPEEDRUN_CARDS.find(card => card.slug === slug);
  const weights: Record<number, number> = HUNTING_SPEEDRUN_SEASON.cardWeights;
  const weight = card && weights[card.cardId];
  const TypeIcon = typeDetails.Icon;
  const multiplierRelations = getProviderRelationsForSource({
    type: "card",
    slug,
  });
  const hasContent = content.trim().length > 0;

  return (
    <>
      <TableOfContents enabled={hasContent && metadata.toc !== false} />
      <div className="mx-auto max-w-6xl">
        <CatalogBackLink href={`/hunting-speedrun#card-${slug}`}
          className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm text-foreground-muted outline-none hover:text-foreground-strong focus-visible:underline focus-visible:underline-offset-4 max-lg:hidden">
          <ArrowLeft size={16} aria-hidden />返回猎场竞速图鉴
        </CatalogBackLink>
        <section
          aria-labelledby="card-title"
          className="grid overflow-hidden rounded-panel border border-line bg-surface-2 lg:grid-cols-[430px_minmax(0,1fr)]"
        >
          <div className="flex items-center justify-center border-b border-line bg-surface-inset/55 p-5 sm:p-7 lg:border-r lg:border-b-0">
            <div className="relative aspect-[960/1266] w-full max-w-[320px] overflow-hidden rounded-card shadow-2xl shadow-black/35 lg:max-w-[360px]">
              <Image
                src={getAssetPath(icon)}
                alt={title}
                fill
                priority
                sizes="(max-width: 1023px) 320px, 360px"
                className="object-contain"
              />
            </div>
          </div>

          <div className="flex min-w-0 flex-col p-5 sm:p-8 lg:p-10">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex min-h-8 items-center gap-1.5 rounded-badge border px-2.5 py-1 text-sm font-medium ${typeDetails.className}`}
              >
                <TypeIcon aria-hidden="true" className="h-4 w-4" />
                {typeDetails.label}
              </span>
              {tag && (
                <span className="inline-flex min-h-8 items-center gap-1.5 rounded-badge border border-line-strong bg-surface-3/70 px-2.5 py-1 text-sm text-foreground-secondary">
                  <Tag aria-hidden="true" className="h-4 w-4" />
                  {tag}
                </span>
              )}
            </div>

            <h1
              id="card-title"
              className="mt-5 break-words text-3xl font-bold text-foreground-strong sm:text-4xl"
            >
              {title}
            </h1>
            {card && (
              <p className="mt-3 text-sm text-foreground-muted">
                {weight ? `${HUNTING_SPEEDRUN_SEASON.season} · 抽取权重 ${weight}` : "往期卡片"}
                <span className="ml-4">ID {card.cardId}</span>
              </p>
            )}

            <section aria-labelledby="card-effect-heading" className="mt-8 border-t border-line pt-6">
              <h2
                id="card-effect-heading"
                className="text-sm font-semibold text-foreground-muted"
              >
                卡片效果
              </h2>
              <p className="mt-2 max-w-2xl text-base leading-7 text-foreground sm:text-lg sm:leading-8">
                {effect}
              </p>
            </section>

            {multiplierRelations.length > 0 && (
              <section
                id="multiplier-provider"
                aria-labelledby="card-multiplier-heading"
                className="mt-6 border-t border-line pt-6"
              >
                <h2
                  id="card-multiplier-heading"
                  className="mb-3 text-sm font-semibold text-foreground-muted"
                >
                  伤害乘区
                </h2>
                <MultiplierBadges relations={multiplierRelations} />
              </section>
            )}
          </div>
        </section>

        {hasContent && (
          <article className="prose prose-lg prose-invert mx-auto mt-10 max-w-4xl">
            <MDXRemote
              source={content}
              components={mdxComponents}
              options={mdxOptions}
            />
          </article>
        )}
      </div>
    </>
  );
}
