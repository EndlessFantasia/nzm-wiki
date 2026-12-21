"use client";

import Link from "next/link";
import { ArrowLeft, ExternalLink, Plus, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { BuildFields } from "@/components/build-guides/BuildFields";
import { OnlineDetail } from "@/components/build-guides/OnlineDetail";
import type { BuildCatalog } from "@/lib/build-catalog";
import { buildDocument, type BuildDocument } from "@/lib/build-document";
import { DESKTOP_BEFORE_AUTO_RELOAD_EVENT } from "@/lib/desktop";
import { newDocument, onlineCard } from "@/lib/online-build";
import { requestWiki, StudioError, type Dashboard } from "./api";

const metadata = z.object({
  id: z.uuid(), author: z.string(), version: z.number(), updatedAt: z.number(),
  published: z.number().nullable(), publishedAt: z.number().nullable(),
});
const list = z.object({ guides: metadata.extend({ title: z.string() }).array() });
const head = metadata.extend({
  document: buildDocument,
  history: z.array(z.object({
    version: z.number(), createdAt: z.number(), editor: z.string(), title: z.string(),
    operation: z.enum(["save", "publish", "restore", "unpublish"]),
  })),
});
type Head = z.infer<typeof head>;
type Item = z.infer<typeof metadata>;
type Props = { author: Dashboard["author"]; catalog: BuildCatalog; close: () => void };
const operations = { save: "保存草稿", publish: "发布", restore: "恢复历史版本", unpublish: "下架" };
const btn = "inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-control px-3 text-sm outline-none focus-visible:underline disabled:opacity-50";
const control = btn + " border border-line bg-surface-3 hover:bg-surface-hover";
const primary = btn + " bg-accent font-semibold text-canvas hover:brightness-110";
const subtle = btn + " text-foreground-secondary hover:bg-surface-hover";
const panel = "divide-y divide-line-subtle rounded-panel border border-line bg-surface-2";
const row = "flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5";
const time = (s: number) => new Date(s * 1000).toLocaleString("zh-CN", { dateStyle: "short", timeStyle: "short", hour12: false });

function stateLabel(item: Item) {
  if (!item.published) return item.publishedAt ? "已下架" : "草稿";
  return item.version === item.published ? "已发布" : "已发布 · 有新草稿";
}

function problem(e: unknown) {
  if (e instanceof StudioError) return e.code === "expired" ? "登录已失效。请在新标签页重新登录后再保存。" : e.message;
  return "暂时无法访问攻略服务，请稍后重试。";
}

function PublishedLink({ item }: { item: Item }) {
  return item.published ? (
    <Link href={`/builds?id=${item.id}`} className={subtle} target="_blank" rel="noopener noreferrer">
      查看公开版 <ExternalLink size={14} />
    </Link>
  ) : null;
}

export function GuideDesk({ author, catalog, close }: Props) {
  const [guides, setGuides] = useState<z.infer<typeof list>["guides"]>([]);
  const [editing, setEditing] = useState<Head | "new" | null>(null);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (editing) return;
    let active = true;
    async function load() {
      try {
        const result = list.parse(await requestWiki("builds", { action: "manage" }));
        if (active) setGuides(result.guides);
      } catch (e) {
        if (active) setError(problem(e));
      } finally {
        if (active) setBusy(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [editing, reload]);

  function refresh() {
    setBusy(true);
    setError("");
    setEditing(null);
    setReload((value) => value + 1);
  }

  async function open(id: string) {
    setBusy(true);
    setError("");
    try {
      setEditing(head.parse(await requestWiki("builds", { action: "edit", id })));
    } catch (e) {
      setError(problem(e));
    } finally {
      setBusy(false);
    }
  }
  if (editing) return <Editor initial={editing === "new" ? null : editing} author={author} catalog={catalog} close={refresh} />;
  return (
    <div className="space-y-5">
      <button className={subtle} onClick={close}><ArrowLeft size={16} />创作者中心</button>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{author.role === "admin" ? "全部攻略" : "我的攻略"}</h1>
        <div className="flex gap-2">
          <button className={subtle} disabled={busy} aria-label="刷新攻略列表" onClick={refresh}><RefreshCw size={16} /></button>
          <button className={primary} disabled={busy} onClick={() => setEditing("new")}><Plus size={16} />新建攻略</button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {busy && <p role="status" className="text-sm text-foreground-muted">正在读取攻略…</p>}
      {!busy && !error && <section className={panel}>
        {!guides.length && <p className="px-5 py-12 text-center text-sm text-foreground-muted">暂无攻略，点击「新建攻略」开始配装。</p>}
        {guides.map((g) => (
          <div className={row} key={g.id}>
            <div className="min-w-0 space-y-1.5 [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold">{g.title}</h2>
                <span className={g.published ? "text-xs text-accent" : "text-xs text-foreground-muted"}>{stateLabel(g)}</span>
              </div>
              <p className="text-xs leading-5 text-foreground-muted">{g.author} · 版本 {g.version} · {time(g.updatedAt)}</p>
            </div>
            <div className="flex items-center gap-2">
              <PublishedLink item={g} />
              <button className={control} onClick={() => open(g.id)}>编辑</button>
            </div>
          </div>
        ))}
      </section>}
    </div>
  );
}

const tabs = { edit: "编辑", preview: "预览", history: "历史版本" };
function Editor({ initial, author, catalog, close }: Props & { initial: Head | null }) {
  const [saved, setSaved] = useState(initial);
  const [doc, setDoc] = useState<BuildDocument>(() => initial?.document ?? newDocument(catalog));
  const [tab, setTab] = useState<keyof typeof tabs>("edit");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dirty = JSON.stringify(doc) !== JSON.stringify(saved?.document ?? newDocument(catalog));
  const owner = saved?.author ?? author.nickname;
  const preview = tab === "preview" ? onlineCard(catalog, doc, owner, saved?.id ?? "preview") : null;
  useEffect(() => {
    if (!dirty && !busy) return;
    function protect(e: Event) { e.preventDefault(); }
    function navigating(e: MouseEvent) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0 || !(e.target instanceof Element)) return;
      const link = e.target.closest("a");
      if (link && link.target !== "_blank" && !window.confirm("有尚未保存的修改，确定离开？")) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", protect);
    window.addEventListener(DESKTOP_BEFORE_AUTO_RELOAD_EVENT, protect);
    document.addEventListener("click", navigating, true);
    return () => {
      window.removeEventListener("beforeunload", protect);
      window.removeEventListener(DESKTOP_BEFORE_AUTO_RELOAD_EVENT, protect);
      document.removeEventListener("click", navigating, true);
    };
  }, [dirty, busy]);

  async function write(command: object, message: string) {
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = head.parse(await requestWiki("builds", command));
      setSaved(result);
      setDoc(result.document);
      setTab("edit");
      setNotice(message);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(problem(e));
    } finally {
      setBusy(false);
    }
  }

  function save(publish: boolean) {
    if (!doc.title.trim()) return setError("请先填写攻略标题。");
    if (publish && !doc.summary.trim()) return setError("发布前请填写摘要。");
    if (!buildDocument.safeParse(doc).success) return setError("请检查内容长度，最多 8 个标签，每个最多 16 个字符。");
    if (publish && !window.confirm("确认发布当前内容？发布后所有访客都可以阅读。")) return;
    void write({ action: "save", id: saved?.id ?? null, version: saved?.version ?? 0, document: doc, publish },
      publish ? "攻略已发布" : "已保存草稿，公开内容未改变");
  }

  return (
    <fieldset disabled={busy} className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className={subtle} onClick={() => {
          if (!dirty || window.confirm("放弃尚未保存的修改并返回列表？")) close();
        }}><ArrowLeft size={16} />攻略列表</button>
        <span className="min-w-0 break-all text-sm text-foreground-muted">S4.5 · {owner} · {saved ? stateLabel(saved) : "新建攻略"}</span>
      </div>
      <div className="sticky top-(--site-header-height) z-40 space-y-2 border-b border-line bg-canvas py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1">
            {(Object.keys(tabs) as (keyof typeof tabs)[]).map((key) => (
              <button key={key} aria-pressed={tab === key} disabled={key === "history" && !saved}
                className={btn + (tab === key ? " bg-surface-active text-accent" : " text-foreground-muted hover:bg-surface-hover")}
                onClick={() => setTab(key)}>{tabs[key]}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-foreground-muted">{busy ? "提交中…" : dirty ? "未保存" : saved ? `版本 ${saved.version}` : ""}</span>
            <button className={control} disabled={!dirty && !!saved} onClick={() => save(false)}>保存草稿</button>
            <button className={primary} disabled={!dirty && saved?.published === saved?.version && !!saved}
              onClick={() => save(true)}>{saved?.published ? "发布更新" : "发布"}</button>
          </div>
        </div>
        {(error || notice) && <p role={error ? "alert" : "status"} className={error ? "text-sm text-red-400" : "text-sm text-accent"}>{error || notice}</p>}
      </div>
      {saved?.published && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PublishedLink item={saved} />
          <button className={subtle + " text-red-400"} onClick={() => {
            if (dirty) return setError("请先保存草稿再下架。");
            if (window.confirm("下架后公开链接将无法访问，草稿和历史版本会保留。确定下架？")) {
              void write({ action: "unpublish", id: saved.id, version: saved.version }, "已下架，草稿和历史版本已保留");
            }
          }}>下架攻略</button>
        </div>
      )}
      {tab === "edit" && <BuildFields key={saved?.version ?? 0} catalog={catalog} doc={doc} change={(next) => {
        setDoc(next); setError(""); setNotice("");
      }} />}
      {tab === "preview" && (preview ? <OnlineDetail guide={preview} /> : <p>图鉴版本不匹配，请重新选择配装。</p>)}
      {tab === "history" && saved && (
        <section className={panel}>
          {saved.history.map((h) => (
            <div key={h.version} className={row}>
              <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
                <h2 className="font-semibold">版本 {h.version} · {h.title}
                  {saved.published === h.version && <span className="ml-2 text-xs text-accent">当前公开版</span>}
                </h2>
                <p className="text-xs text-foreground-muted">{operations[h.operation]} · {h.editor} · {time(h.createdAt)}</p>
              </div>
              {h.version < saved.version && <button className={control} onClick={() => {
                if (dirty) return setError("请先保存当前修改，再恢复历史版本。");
                if (window.confirm(`将版本 ${h.version} 恢复为新草稿？当前公开内容不会改变。`)) {
                  void write({ action: "restore", id: saved.id, version: saved.version, revision: h.version }, "已恢复为新草稿");
                }
              }}>恢复为草稿</button>}
            </div>
          ))}
        </section>
      )}
    </fieldset>
  );
}
