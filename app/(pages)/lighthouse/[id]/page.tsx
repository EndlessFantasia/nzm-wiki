import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OverlimitCardDetail } from "@/components/OverlimitCardDetail";
import { stripInlineDescriptionMarkup } from "@/components/InlineDescription";
import { getLighthouseCard, getLighthouseCatalog } from "@/lib/lighthouse";

export function generateStaticParams() {
  return getLighthouseCatalog().cards.map(card => ({ id: card.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const card = getLighthouseCard((await params).id);
  if (!card) return {};
  return { title: `${card.name} · 灯塔保卫战`, description: stripInlineDescriptionMarkup(card.description),
    alternates: { canonical: `/lighthouse/${card.id}` } };
}

export default async function LighthouseCardPage({ params }: { params: Promise<{ id: string }> }) {
  const card = getLighthouseCard((await params).id);
  if (!card) notFound();
  return <div className="mx-auto max-w-4xl space-y-5 py-6">
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <Link href="/lighthouse" className="inline-flex min-h-11 items-center text-foreground-secondary hover:text-foreground-strong outline-none focus-visible:underline focus-visible:underline-offset-4">← 灯塔保卫战图鉴</Link>
      <span className="text-amber-300">{getLighthouseCatalog().season.label}</span>
    </div>
    <OverlimitCardDetail card={card} sourceMode="lighthouse" sourceSeason={getLighthouseCatalog().season.id} />
  </div>;
}
