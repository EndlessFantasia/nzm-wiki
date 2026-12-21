import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Check, Link2 } from "lucide-react";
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

export function OnlineDetail({ guide, publishedAt }: { guide: OnlineCard; publishedAt?: number }) {
  const [copy, setCopy] = useState<"idle" | "copied" | "manual">("idle");
  const { tree, light, dark, levels, route } = guide.talent;
  const path = `/guides/season-talents/s4/${tree.id}`;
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
      <section className="border-t border-line py-5">
        <div className="mb-4 flex flex-wrap items-center gap-4">
          <h2 className="text-xl font-semibold">赛季天赋</h2>
          <Link className="text-accent hover:underline" href={path}>{tree.name} ↗</Link>
          <span className="text-sm tabular-nums text-foreground-muted">{route}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {[light, dark].map((p) => (
            <Link key={p.id} href={`${path}?passive=${p.id}`} className="flex items-center gap-3 rounded-card border border-line bg-surface-2 p-3 hover:bg-surface-hover">
              <Image src={getAssetPath(p.icon)} alt="" width={44} height={44} />
              <span><span className="block text-xs text-foreground-muted">{p.energy === "light" ? "光能被动" : "暗能被动"}</span>{p.name}</span>
            </Link>
          ))}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {tree.nodes.filter((n) => levels[n.id]).map((n) => (
            <Link key={n.id} href={`${path}?node=${n.id}`}
              className="flex items-center gap-3 rounded-control bg-surface-2 p-3 text-sm hover:bg-surface-hover">
              <Image src={getAssetPath(n.icon)} alt="" width={36} height={36} />
              <span><span className="block text-xs text-foreground-muted">阶段 {n.phase}</span>{n.name}</span>
              <span className="ml-auto shrink-0 tabular-nums text-accent">{levels[n.id]} / {n.maxLevel}</span>
            </Link>
          ))}
        </div>
      </section>
      {guide.content.trim() && <Instructions text={guide.content} />}
    </article>
  );
}
