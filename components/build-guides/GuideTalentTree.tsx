import { LockKeyhole, Plus, Undo2 } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { GuideTalentNode } from "@/components/season-talents/TalentEditor";
import { getSectionNodes, S4TalentGrid, TALENT_SECTIONS } from "@/components/season-talents/s4/TalentGrid";
import type { BuildTree } from "@/lib/build-catalog";
import { isTalentNodeUnlocked, setTalentNodeLevel, type SeasonTalentNodeData } from "@/lib/season-talent-builder";

type TreeProps = {
  tree: BuildTree;
  levels: Record<string, number>;
  onChange?: (levels: Record<string, number>) => void;
};

type Selection = { node: SeasonTalentNodeData; anchor: HTMLButtonElement };

function LevelPicker({ tree, levels, onChange, selection, close }: Required<TreeProps> & {
  selection: Selection;
  close: () => void;
}) {
  const { node, anchor } = selection;
  const panel = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<number>();
  const level = levels[node.id] ?? 0;
  const setLevel = (value: number) => setTalentNodeLevel(tree, levels, node.id, value);
  const max = setLevel(node.maxLevel)[node.id] ?? 0;
  const previous = !level && node.mutualGroup
    ? tree.nodes.find((n) => n.mutualGroup === node.mutualGroup && levels[n.id])
    : undefined;
  const min = previous ? Math.min(levels[previous.id], node.maxLevel) : 1;
  const shown = preview ?? (level || min);
  const description = node.descriptions[shown - 1]?.replace(/<[^>]+>/g, "");
  const locked = !isTalentNodeUnlocked(node, tree.nodes, levels);

  useLayoutEffect(() => {
    const box = panel.current!;
    const container = box.parentElement!;
    function place() {
      const bounds = container.getBoundingClientRect();
      const target = anchor.getBoundingClientRect();
      const center = target.left + target.width / 2;
      const left = Math.max(8, Math.min(center - box.offsetWidth / 2, window.innerWidth - box.offsetWidth - 8));
      const above = target.bottom + 40 + box.offsetHeight > window.innerHeight && target.top > box.offsetHeight + 24;
      box.style.left = `${left - bounds.left}px`;
      box.style.top = `${(above ? target.top - box.offsetHeight - 14 : target.bottom + 32) - bounds.top}px`;
      box.style.setProperty("--tip-x", `${center - left}px`);
      box.dataset.side = above ? "above" : "below";
    }
    function dismiss(e: Event) {
      if (e.target instanceof Node && !box.contains(e.target) && !anchor.contains(e.target)) close();
    }
    place();
    (box.querySelector<HTMLButtonElement>("button[data-initial]") ?? box).focus({ preventScroll: true });
    const observer = new ResizeObserver(place);
    observer.observe(box);
    observer.observe(container);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [anchor, close]);

  function choose(value?: number) {
    if (value !== undefined && value !== level) onChange(setLevel(value));
    close();
    anchor.focus({ preventScroll: true });
  }

  const action = "min-h-10 cursor-pointer rounded-control text-sm font-semibold outline-none focus-visible:underline focus-visible:underline-offset-4";
  return (
    <div ref={panel} role="dialog" tabIndex={-1} aria-label={`调整${node.name}等级`}
      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); choose(); } }}
      className="group/picker absolute z-30 w-[min(18rem,calc(100vw-1rem))] rounded-card border border-line-strong bg-surface-2 p-3 text-foreground shadow-xl shadow-black/50 outline-none">
      <span aria-hidden="true" className="absolute left-[var(--tip-x)] size-3 -translate-x-1/2 rotate-45 border-line-strong bg-surface-2 group-data-[side=below]/picker:-top-1.5 group-data-[side=below]/picker:border-l group-data-[side=below]/picker:border-t group-data-[side=above]/picker:-bottom-1.5 group-data-[side=above]/picker:border-b group-data-[side=above]/picker:border-r" />
      <div className="flex min-h-7 items-center gap-2">
        <strong className="text-sm">{node.name}</strong>
        <span className="text-xs tabular-nums text-[color:var(--s4-accent)]">{shown} 级效果</span>
        {level > 0 && (
          <button type="button" data-initial={node.maxLevel === 1 || undefined} onClick={() => choose(0)}
            className="ml-auto inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-control px-1.5 text-xs text-foreground-muted outline-none hover:bg-surface-hover hover:text-foreground focus-visible:underline">
            <Undo2 size={14} />清空
          </button>
        )}
      </div>
      <p className="mt-1 text-xs leading-5 text-foreground-secondary">{description}</p>
      {!max ? (
        <p className="mt-2 text-xs text-foreground-muted">{locked
          ? node.column >= 5 ? "需先投入至少 1 点前置天赋" : "需先点满一个前置天赋"
          : "点数不足，请先从其他节点退点"}</p>
      ) : previous ? (
        <button type="button" data-initial onClick={() => choose(min)}
          className={`${action} mt-3 w-full bg-surface-active hover:bg-surface-hover`}>
          替换「{previous.name}」并继承 {min} 级
        </button>
      ) : node.maxLevel === 1 ? (
        !level && <button type="button" data-initial onClick={() => choose(1)}
          className={`${action} mt-3 w-full bg-surface-active hover:bg-surface-hover`}>投入 1 点</button>
      ) : (
        <div className="mt-3 flex gap-1.5" onMouseLeave={() => setPreview(undefined)}>
          {Array.from({ length: node.maxLevel }, (_, i) => i + 1).map((value) => (
            <button key={value} type="button" aria-label={`${value} 级`} aria-pressed={level === value}
              data-initial={value === (level || 1) || undefined} disabled={value > max}
              onMouseEnter={() => setPreview(value)} onFocus={() => setPreview(value)} onBlur={() => setPreview(undefined)}
              onClick={() => choose(value)}
              className={`${action} flex-1 tabular-nums disabled:cursor-not-allowed disabled:opacity-35 ${value === level
                ? "bg-[var(--s4-accent)] text-canvas"
                : "bg-surface-3 enabled:hover:bg-surface-active"}`}>
              {value}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function GuideTalentTree({ tree, levels, onChange }: TreeProps) {
  const [selection, setSelection] = useState<Selection>();
  const close = useCallback(() => setSelection(undefined), []);
  return (
    <div className="relative grid gap-3 @2xl:grid-cols-[3fr_4fr]">
      {TALENT_SECTIONS.map((section) => {
        const nodes = getSectionNodes(tree.nodes, section);
        const points = nodes.reduce((sum, n) => sum + (levels[n.id] ?? 0), 0);
        return (
          <div key={section.kind} className={`rounded-card border border-line bg-linear-145 to-transparent to-50% pb-1 ${
            section.kind === "exclusive"
              ? "border-t-[color:var(--s4-accent)] from-[var(--s4-accent-soft)] text-[color:var(--s4-accent)]"
              : "border-t-cyan-200/50 from-sky-400/10 text-cyan-100/80"
          }`}>
            <h3 className="flex items-center gap-2 px-4 pt-3 text-sm font-semibold">
              <span className="size-1.5 rounded-full bg-current" />
              {section.label}
              <span className="ml-auto text-xs font-normal tabular-nums text-foreground-muted">{points} 点</span>
            </h3>
            <S4TalentGrid section={section} nodes={nodes} levels={levels} renderNode={(node, style) => {
              const level = levels[node.id] ?? 0;
              const expanded = selection?.node.id === node.id;
              const locked = onChange && !level && !isTalentNodeUnlocked(node, tree.nodes, levels);
              return (
                <GuideTalentNode key={node.id} node={node} style={style} level={level}
                  href={`/guides/season-talents/s4/${tree.id}?node=${node.id}`}
                  edit={onChange && { expanded, open: (anchor) => setSelection(expanded ? undefined : { node, anchor }) }}>
                  {onChange && !level && (
                    <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-badge bg-surface-3 text-foreground-secondary">
                      {locked ? <LockKeyhole size={11} /> : <Plus size={13} />}
                    </span>
                  )}
                </GuideTalentNode>
              );
            }} />
          </div>
        );
      })}
      {onChange && selection && (
        <LevelPicker key={selection.node.id} tree={tree} levels={levels} onChange={onChange} selection={selection} close={close} />
      )}
    </div>
  );
}
