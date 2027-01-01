"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { FadeInImage } from "@/components/FadeInImage";
import { action, active, idle, useTechPlan } from "@/components/traps/TrapControls";
import { getAssetPath } from "@/lib/path";
import { BRANCHES, canLearn, toggleTech, type TechNode, type TechTree } from "@/lib/trap-tech";

type Tower = { id: number; name: string; slug: string; position: string; area: string };

function TechInfo({ node, tree, learned, traps }: {
  node: TechNode; tree: TechTree; learned: ReadonlySet<number>; traps: Tower[];
}) {
  const previous = tree.nodes.find(n => n.id === node.previous);
  const unlocked = learned.has(node.id);
  const missing = node.minimum - learned.size;
  const requires = previous && !learned.has(previous.id);
  const affected = traps.filter(t => node.targets?.includes(t.id) || node.position === t.position
    || (node.cells && Number(t.area[0]) ** 2 === node.cells) || (node.effect === "repair" && t.name === "修理站"));
  return (
    <div className="space-y-3 text-sm leading-relaxed" aria-live="polite">
      <div className="flex items-center gap-3">
        <FadeInImage src={getAssetPath(node.icon)} alt="" width={56} height={56} className="size-12 object-contain" />
        <div>
          <h2 className="text-lg font-semibold text-foreground-strong">{node.name}</h2>
          <p className="text-xs text-foreground-muted">{BRANCHES[node.branch - 1]} · 第 {node.step} 层 · {node.cost} 科技值</p>
        </div>
      </div>
      <p>{node.description}</p>
      {unlocked
        ? <p className="text-accent">已点亮 · 再点一次可撤回</p>
        : <div className="text-foreground-muted">
            {requires && <p>需先点亮本路第 {previous.step} 层「{previous.name}」。</p>}
            {missing > 0 && <p>需累计点亮 {node.minimum} 个节点，还差 {missing} 个。</p>}
            {!requires && missing <= 0 && <p className="text-accent">已满足前置条件，可点亮。</p>}
          </div>}
      {affected.length > 0 && <div className="border-t border-line-subtle pt-3">
        <p className="mb-1.5 text-xs text-foreground-muted">{node.affixCells ? "适用陷阱（常规为 4 格）" : "适用陷阱"}</p>
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {affected.map(t => <Link key={t.id} href={`/traps/${encodeURIComponent(t.slug)}`}
            className="text-accent-prose hover:underline focus-visible:underline">{t.name}</Link>)}
        </div>
      </div>}
    </div>
  );
}

export default function TechPlanner({ tree, traps }: { tree: TechTree; traps: Tower[] }) {
  const { plan, learned, update } = useTechPlan(tree);
  const [inspected, inspect] = useState(tree.nodes[0]);
  const [expanded, expand] = useState<TechNode | null>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLDivElement>(null);
  const [last, setLast] = useState<Pick<typeof plan, "ids" | "mode"> | null>(null);
  const [message, setMessage] = useState("");
  const spent = tree.nodes.reduce((sum, n) => sum + (learned.has(n.id) ? n.cost : 0), 0);
  const lanes = BRANCHES.map((name, index) => ({
    name, nodes: tree.nodes.filter(n => n.branch === index + 1),
  }));

  // Only a completed click moves the inline details. Moving them on focus
  // shifts the next touch target away before the browser can dispatch click.
  useLayoutEffect(() => {
    const panel = details.current;
    if (!panel?.offsetHeight || !toolbar.current) return;
    const row = panel.previousElementSibling!.getBoundingClientRect();
    const top = toolbar.current.getBoundingClientRect().bottom;
    const overflow = panel.getBoundingClientRect().bottom - window.innerHeight + 12;
    if (row.top < top || overflow > 0) {
      window.scrollBy({ top: Math.min(row.top - top, Math.max(0, overflow)), behavior: "instant" });
    }
  }, [expanded]);

  function save(ids: number[], text: string) {
    setLast({ ids: plan.ids, mode: plan.mode });
    update({ ids, mode: ids.length ? "custom" : "normal" });
    setMessage(text);
  }

  function choose(node: TechNode) {
    inspect(node);
    expand(node);
    const next = toggleTech(tree, learned, node);
    if (next.size === learned.size) {
      setMessage(`${node.name} · 前置条件未满足`);
      return;
    }
    const count = learned.size - next.size - 1;
    save([...next], next.has(node.id) ? `已点亮「${node.name}」`
      : `已撤回「${node.name}」${count > 0 ? `及 ${count} 个依赖节点` : ""}`);
  }

  return (
    <div className="@container">
      <p className="mb-4 text-sm leading-6 text-foreground-secondary">
        通关任意塔防地图的炼狱难度即可解锁，仅在携带词缀的挑战难度中生效；三条路线共享累计点亮数量。
      </p>
      <div className="grid items-start gap-5 @min-[840px]:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <div ref={toolbar} className="sticky top-(--site-header-height) z-10 space-y-2 border-b border-line bg-canvas pb-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 whitespace-nowrap text-sm tabular-nums text-foreground-secondary @max-[330px]:text-xs">
                <span>已点亮 <strong className="text-xl text-accent">{learned.size}</strong> / {tree.nodes.length}</span>
                <span><span className="@max-[330px]:hidden">消耗 </span>{spent} 科技值</span>
                <Link href="/tower-defense/compare" className="text-accent-prose hover:underline focus-visible:underline @min-[840px]:hidden">对比 DPS →</Link>
              </div>
              <div className="flex gap-2">
                <button type="button" className={`${action} ${idle}`} disabled={!last}
                  onClick={() => {
                    if (last) {
                      update(last);
                      setLast(null);
                      setMessage("已撤销上一步");
                    }
                  }}>撤销</button>
                <button type="button" className={`${action} ${idle}`} disabled={!learned.size}
                  onClick={() => save([], "已重置加点")}>重置</button>
                <button type="button" className={`${action} ${active}`} disabled={learned.size === tree.nodes.length}
                  onClick={() => save(tree.nodes.map(n => n.id), "已点亮全部科技")}>全部点亮</button>
              </div>
            </div>
            <p role="status" className="text-xs leading-5 text-foreground-muted @min-[840px]:hidden">
              {message || "点按节点查看或点亮，再次点按可撤回。"}
            </p>
            <div className="grid grid-cols-3 gap-2 text-center">
              {lanes.map(({ name, nodes }) => (
                <div key={name} className="font-semibold">{name}
                  <span className="ml-1.5 text-xs font-normal tabular-nums text-foreground-muted">
                    {nodes.filter(n => learned.has(n.id)).length}/{nodes.length}
                  </span>
                </div>
              ))}
            </div>
          </div>
          {lanes[0].nodes.map((row, index) => (
            <div key={row.step}>
              {index > 0 && row.minimum !== lanes[0].nodes[index - 1].minimum &&
                <div className="mt-4 flex items-center gap-3 text-xs text-foreground-muted">
                  <div className="h-px flex-1 bg-line" />
                  <span className={learned.size >= row.minimum ? "text-accent" : ""}>累计点亮 {row.minimum} 个节点</span>
                  <div className="h-px flex-1 bg-line" />
                </div>}
              <div className="grid grid-cols-3 gap-x-2 sm:gap-x-4">
                {lanes.map(({ nodes }) => {
                  const node = nodes[index];
                  const on = learned.has(node.id);
                  const available = canLearn(node, learned);
                  const current = inspected.id === node.id;
                  return (
                    <div key={node.id} className="relative min-w-0 pt-4">
                      {!!node.previous && nodes[index-1].minimum === node.minimum && (
                        <span aria-hidden className={`absolute inset-x-1/2 top-0 h-4 w-px ${on ? "bg-accent" : "bg-line-active"}`} />
                      )}
                      <button type="button" aria-pressed={on}
                        aria-label={`${BRANCHES[node.branch-1]}第${node.step}层 ${node.name} ${on ? "已点亮" : available ? "可点亮" : "未解锁"}`}
                        onClick={() => choose(node)} onFocus={() => inspect(node)}
                        onPointerEnter={e => { if (e.pointerType === "mouse") inspect(node); }}
                        className={`relative flex min-h-16 w-full scroll-mt-60 flex-col items-center justify-center gap-1 rounded-card border p-2 text-sm transition-colors focus-visible:underline focus-visible:underline-offset-4 focus-visible:outline-none sm:flex-row sm:gap-2.5 ${on
                          ? "border-accent/65 bg-surface-active text-accent"
                          : available ? "border-line-active bg-surface-3 text-foreground-strong hover:bg-surface-hover"
                            : "border-line bg-surface-2 text-foreground-muted hover:border-line-strong"}`}>
                        <FadeInImage src={getAssetPath(node.icon)} width={44} height={44} alt=""
                          className={`shrink-0 object-contain ${node.size === 3 ? "size-11" : node.size === 2 ? "size-10" : "size-8"} ${on ? "" : available ? "opacity-90" : "opacity-40"}`} />
                        <span className={current ? "font-bold" : "font-medium"}>{node.name}</span>
                        {on && <span aria-hidden className="absolute right-1.5 top-0.5 text-xs">✓</span>}
                      </button>
                    </div>
                  );
                })}
              </div>
              {expanded?.step === row.step && <div ref={details} className="mt-3 rounded-card border border-line bg-surface-2 p-3 @min-[840px]:hidden">
                <TechInfo node={expanded} tree={tree} learned={learned} traps={traps} />
              </div>}
            </div>
          ))}
        </div>
        <aside className="space-y-4 @min-[840px]:sticky @min-[840px]:top-[calc(var(--site-header-height)+1rem)]">
          <div className="hidden rounded-panel border border-line bg-surface-2 p-4 @min-[840px]:block">
            <TechInfo node={inspected} tree={tree} learned={learned} traps={traps} />
          </div>
          <div className="space-y-3 text-sm leading-6 text-foreground-muted">
            <p>点亮节点后自动保存到本机并应用到陷阱试算。撤回前置节点时，未满足条件的后续节点也会撤回。</p>
            {message && <p role="status" className="hidden text-foreground-secondary @min-[840px]:block">{message}</p>}
            {plan.mode !== "custom" && learned.size > 0 &&
              <button type="button" onClick={() => update({ mode: "custom" })} className={`${action} ${idle} w-full`}>应用我的科技</button>}
            <Link href="/tower-defense/compare" className={`${action} ${active} w-full`}>对比陷阱 DPS →</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
