import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Check, Link2 } from "lucide-react";
import { getThemeStyle, type S4TalentId } from "@/components/season-talents/s4/TalentGrid";
import { GuideTalentTree } from "./GuideTalentTree";
import { getAssetPath } from "@/lib/path";
import type { OnlineCard } from "@/lib/online-build";
import { LoadoutView } from "./BuildGuideView";

// Treat all author input as text. Only line prefixes have formatting semantics.
function Instructions({ text }: { text: string }) {
  return (
    <section className="space-y-3 border-t border-line py-6 leading-7 text-foreground-secondary">
      {text.split(/\r?\n/).map((line, i) => {
        if (line.startsWith("## ")) return <h2 key={i} className="pt-3 text-xl font-bold text-foreground">{line.slice(3)}</h2>;
        if (line.startsWith("- ")) return <p key={i} className="flex gap-3"><span className="text-accent">•</span>{line.slice(2)}</p>;
        return line.trim() ? <p key={i} className="whitespace-pre-wrap">{line}</p> : null;
      })}
    </section>
  );
}

function GuideTalents({ talent }: { talent: OnlineCard["talent"] }) {
  const { tree, light, dark, levels, route } = talent;
  const path = `/guides/season-talents/s4/${tree.id}`;
  return (
    <section className="@container border-t border-line py-5" style={getThemeStyle(tree.id as S4TalentId)}>
      <h2 className="mb-3 text-xl font-semibold">赛季天赋</h2>
      <div className="mb-3 grid grid-cols-2 gap-2 @2xl:grid-cols-[3fr_2fr_2fr]">
        <Link href={path} className="col-span-2 flex items-center gap-3 hover:underline focus-visible:underline @2xl:col-span-1">
          <Image src={getAssetPath(tree.icon)} alt="" width={56} height={56} />
          <span className="flex items-center gap-1 text-lg font-semibold text-[color:var(--s4-accent)]">
            {tree.name}<ArrowUpRight size={16} aria-hidden="true" />
          </span>
          <span className="text-sm tabular-nums text-foreground-secondary">{route}</span>
        </Link>
        {[light, dark].map((p) => (
          <Link key={p.id} href={`${path}?passive=${p.id}`} prefetch={false}
            className="flex items-center gap-1.5 rounded-card border border-line bg-surface-2 px-1.5 py-2 hover:bg-surface-hover focus-visible:underline @lg:gap-3 @lg:px-3">
            <Image src={getAssetPath(p.icon)} alt="" width={44} height={44} className="size-9 shrink-0 @lg:size-11" />
            <span className="text-sm font-semibold">
              <span className={`block text-xs font-normal ${p.energy === "light" ? "text-amber-200" : "text-sky-200"}`}>
                {p.energy === "light" ? "光能被动" : "暗能被动"}
              </span>
              {p.name}
            </span>
          </Link>
        ))}
      </div>
      <GuideTalentTree tree={tree} levels={levels} />
    </section>
  );
}

export function OnlineDetail({ guide, publishedAt }: { guide: OnlineCard; publishedAt?: number }) {
  const [copy, setCopy] = useState<"idle" | "copied" | "manual">("idle");
  return (
    <article className="mx-auto max-w-5xl space-y-6 py-4 [overflow-wrap:anywhere]">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-3 text-sm text-foreground-muted">
          {publishedAt && <Link href="/builds" className="hover:text-accent focus-visible:underline">← 搭配攻略</Link>}
          <span className="font-semibold text-accent">S4.5 · 猎场</span>
          {guide.tags.map((tag) => <span key={tag} className="rounded-badge bg-surface-3 px-2 py-1 text-xs">{tag}</span>)}
        </div>
        <h1 className="text-2xl font-bold text-foreground-strong sm:text-3xl">{guide.title}</h1>
        <p className="text-foreground-secondary">{guide.summary}</p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-foreground-muted">
          <span>作者 · {guide.author}</span>
          {guide.source && <span>搭配来源 · {guide.source}</span>}
          {publishedAt && <>
            <time>{new Date(publishedAt * 1000).toLocaleDateString("zh-CN")}</time>
            <button className="inline-flex cursor-pointer items-center gap-2 text-accent outline-none focus-visible:underline sm:ml-auto"
              onClick={async () => {
                try { await navigator.clipboard.writeText(location.href); setCopy("copied"); }
                catch { setCopy("manual"); }
              }}>
              {copy === "copied" ? <Check size={16} /> : <Link2 size={16} />}
              {copy === "copied" ? "链接已复制" : copy === "manual" ? "请复制地址栏链接" : "复制分享链接"}
            </button>
          </>}
        </div>
      </header>
      <LoadoutView guide={guide} />
      <GuideTalents talent={guide.talent} />
      {guide.content.trim() && <Instructions text={guide.content} />}
    </article>
  );
}
