"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { z } from "zod";
import { requestWiki, StudioError } from "@/app/studio/api";
import type { BuildCatalog } from "@/lib/build-catalog";
import type { BuildGuideSummary } from "@/lib/build-guides";
import { onlineCard, publicGuide } from "@/lib/online-build";
import { BuildGuideList } from "./BuildGuideView";
import { OnlineDetail } from "./OnlineDetail";

type Props = { catalog: BuildCatalog; legacy: BuildGuideSummary[] };
type Entry = z.infer<typeof publicGuide>;

export function PublicBuilds(props: Props) {
  const id = useSearchParams().get("id");
  return <Results key={id ?? "index"} {...props} id={id} />;
}

function Results({ id, catalog, legacy }: Props & { id: string | null }) {
  const [items, setItems] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (id !== null && !z.uuid().safeParse(id).success) throw new StudioError("notFound");
        const response = await requestWiki("builds", id === null ? { action: "list" } : { action: "read", id }, true);
        const guides = id === null ? z.object({ guides: publicGuide.array() }).parse(response).guides : [publicGuide.parse(response)];
        if (active) setItems(guides);
      } catch (e) {
        if (active) setError(e instanceof StudioError && e.code === "notFound"
          ? "这篇攻略未发布或已下架。" : "暂时无法加载在线攻略。");
      }
    }
    void load();
    return () => { active = false; };
  }, [id, retry]);

  const message = error ? (
    <div role="alert" className="flex flex-wrap items-center gap-3 py-6 text-sm text-foreground-muted">
      {error}
      <button className="cursor-pointer text-accent outline-none focus-visible:underline" onClick={() => {
        setError(""); setRetry((n) => n + 1);
      }}>重试</button>
      {id !== null && <Link href="/builds" className="text-accent">返回列表</Link>}
    </div>
  ) : !items && <p className="py-6 text-sm text-foreground-muted" role="status">正在加载搭配攻略…</p>;

  const cards = (items ?? []).map((g) => onlineCard(catalog, g.document, g.author, g.id)).filter((g) => g !== null);
  if (id !== null) {
    if (message) return message;
    return cards[0] ? <OnlineDetail guide={cards[0]} publishedAt={items?.[0].publishedAt} />
      : <p className="py-6">图鉴版本与攻略不匹配，请刷新后重试。 <Link href="/builds" className="text-accent">返回列表</Link></p>;
  }

  const guides = [...cards, ...legacy];
  const terms = query.trim().toLowerCase().split(/\s+/);
  const visible = guides.filter((g) => {
    const text = [g.title, g.summary, g.source, g.season, ...g.tags, g.talent.treeName, g.talent.passive.name,
      g.season === "s4.5" ? g.author : "", ...Object.values(g.weapons).map((w) => w.title),
      ...Object.values(g.perks).flatMap((slots) => Object.values(slots).map((p) => p?.name))].join(" ").toLowerCase();
    return terms.every((term) => text.includes(term));
  });
  return (
    <div className="mx-auto max-w-6xl space-y-5 py-4 2xl:max-w-none">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold sm:text-3xl">搭配攻略</h1>
        <div className="flex w-full items-center gap-4 sm:w-auto">
          <span className="shrink-0 text-sm text-foreground-muted">{visible.length} 篇</span>
          <input type="search" aria-label="搜索攻略" placeholder="搜索武器、插件、天赋或作者" value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 rounded-control border border-line bg-surface-inset px-3 py-2.5 text-sm outline-none focus-visible:border-accent sm:w-72" />
        </div>
      </div>
      {message}
      {items && cards.length < items.length && <p className="text-sm text-foreground-muted">部分攻略引用的图鉴已更新，请刷新后重试。</p>}
      {visible.length > 0 || (!message && !guides.length)
        ? <BuildGuideList guides={visible} />
        : guides.length > 0 && <p className="py-10 text-center text-foreground-muted">没有匹配的攻略</p>}
    </div>
  );
}
