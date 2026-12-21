"use client";

import { ArrowLeftRight } from "lucide-react";
import { useMemo, type CSSProperties, type ReactNode } from "react";
import type { SeasonTalentNodeData } from "@/lib/season-talent-builder";
import { TalentConnectorLines, TalentTreeSections } from "../TalentEditor";

export type S4TalentId = "dual-star" | "matrix-symbiosis" | "black-hole" | "rift-focus";

const THEMES: Record<
  S4TalentId,
  { accent: string; accentSoft: string; glow: string }
> = {
  "rift-focus": {
    accent: "#f6bd61",
    accentSoft: "rgba(246,189,97,0.16)",
    glow: "rgba(246,189,97,0.45)",
  },
  "dual-star": {
    accent: "#c06cff",
    accentSoft: "rgba(192,108,255,0.16)",
    glow: "rgba(192,108,255,0.46)",
  },
  "matrix-symbiosis": {
    accent: "#ff6557",
    accentSoft: "rgba(255,101,87,0.24)",
    glow: "rgba(255,101,87,0.52)",
  },
  "black-hole": {
    accent: "#52c8ff",
    accentSoft: "rgba(82,200,255,0.22)",
    glow: "rgba(82,200,255,0.54)",
  },
};

export function getThemeStyle(id: S4TalentId): CSSProperties {
  const theme = THEMES[id];
  return {
    "--s4-accent": theme.accent,
    "--s4-accent-soft": theme.accentSoft,
    "--s4-glow": theme.glow,
  } as CSSProperties;
}

function getDesktopColumn(column: number) {
  return column >= 5 ? column - 1 : column;
}

type MutualPair = {
  id: string;
  members: [SeasonTalentNodeData, SeasonTalentNodeData];
  column: number;
  phase: number;
};

function getMutualPairs(nodes: readonly SeasonTalentNodeData[]) {
  const groups = new Map<string, SeasonTalentNodeData[]>();
  for (const node of nodes) {
    if (!node.mutualGroup) continue;
    const group = groups.get(node.mutualGroup) ?? [];
    group.push(node);
    groups.set(node.mutualGroup, group);
  }

  return Array.from(groups.entries()).flatMap(([id, members]) => {
    if (members.length !== 2 || members[0].phase !== members[1].phase) return [];
    const pair = [...members].sort((a, b) => a.column - b.column) as [
      SeasonTalentNodeData,
      SeasonTalentNodeData,
    ];
    return [
      {
        id,
        members: pair,
        column: (getDesktopColumn(pair[0].column) + getDesktopColumn(pair[1].column)) / 2,
        phase: pair[0].phase,
      } satisfies MutualPair,
    ];
  });
}

function MutualMarker({ pair, levels, layout }: {
  pair: MutualPair;
  levels: Record<string, number>;
  layout: "desktop" | "mobile" | "guide";
}) {
  const [first, second] = pair.members;
  const active = (levels[first.id] ?? 0) > 0 || (levels[second.id] ?? 0) > 0;
  const style = { gridColumn: pair.column, gridRow: layout === "mobile" ? 1 : pair.phase - 1 };
  return (
    <>
      {layout !== "mobile" && (
        <span
          aria-hidden="true"
          className={`pointer-events-none z-[5] place-self-center rounded-card border shadow-[0_8px_24px_rgba(0,0,0,.4)] ${
            layout === "guide"
              ? "h-24 w-[10.5rem] translate-y-1.5 bg-surface-inset"
              : "h-[clamp(5rem,10.5vh,6.75rem)] w-[clamp(10rem,14vw,13.75rem)] bg-[#06131d]"
          } ${active ? "border-[color:var(--s4-accent)]" : "border-cyan-100/30"}`}
          style={style}
        />
      )}
      <span
        role="img"
        aria-label={`${first.name}与${second.name}互斥`}
        className={`pointer-events-none z-20 flex h-7 w-9 place-self-center items-center justify-center ${
          active ? "text-[color:var(--s4-accent)] drop-shadow-[0_0_7px_var(--s4-glow)]" : "text-cyan-100/45"
        }`}
        style={style}
      >
        <ArrowLeftRight aria-hidden="true" className="h-6 w-6" />
      </span>
    </>
  );
}

export function MobileMutualMarkers({ nodes, levels }: {
  nodes: readonly SeasonTalentNodeData[];
  levels: Record<string, number>;
}) {
  return getMutualPairs(nodes).map((pair) => <MutualMarker key={pair.id} pair={pair} levels={levels} layout="mobile" />);
}

export const TALENT_SECTIONS = [
  { label: "专属天赋", columns: 3, kind: "exclusive" },
  { label: "通用天赋", columns: 4, kind: "general" },
] as const;

type TalentSection = (typeof TALENT_SECTIONS)[number];

export function getSectionNodes(nodes: SeasonTalentNodeData[], section: TalentSection) {
  return nodes.filter((node) => !node.isRoot && (section.kind === "exclusive" ? node.column <= 3 : node.column >= 5));
}

// 编辑器使用完整七列，攻略可把左右两区分别排版。连线和节点共享同一套列坐标。
export function S4TalentGrid({ nodes, levels, section, renderNode }: {
  nodes: SeasonTalentNodeData[];
  levels: Record<string, number>;
  section?: TalentSection;
  renderNode: (node: SeasonTalentNodeData, style: CSSProperties) => ReactNode;
}) {
  const columns = section?.columns ?? 7;
  const offset = section?.kind === "general" ? 3 : 0;
  const pairOffset = section ? 80 : 70;
  const mutualPairs = getMutualPairs(nodes);
  const nodeMap = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const pairByNodeId = new Map(
    mutualPairs.flatMap((pair) => pair.members.map((node) => [node.id, pair] as const)),
  );
  const renderedEdges = new Set<string>();
  const paths = nodes.flatMap((target) =>
    target.prerequisites.flatMap((sourceId) => {
      const source = nodeMap.get(sourceId);
      if (!source || source.isRoot || target.isRoot) return [];
      const sourcePair = pairByNodeId.get(source.id);
      const targetPair = pairByNodeId.get(target.id);
      const edgeKey = `${sourcePair?.id ?? source.id}-${targetPair?.id ?? target.id}`;
      if (renderedEdges.has(edgeKey)) return [];
      renderedEdges.add(edgeKey);

      const sourceColumn = sourcePair?.column ?? getDesktopColumn(source.column);
      const targetColumn = targetPair?.column ?? getDesktopColumn(target.column);
      const sourceX = ((sourceColumn - offset - 0.5) / columns) * 100;
      const sourceCenterY = (((sourcePair?.phase ?? source.phase) - 1.5) / 5) * 100;
      const sourceY = sourceCenterY + 8.25;
      const targetX = ((targetColumn - offset - 0.5) / columns) * 100;
      const targetCenterY = (((targetPair?.phase ?? target.phase) - 1.5) / 5) * 100;
      const targetY = targetCenterY - 5.25;
      const midpoint = (sourceY + targetY) / 2;
      const sourceActive = sourcePair
        ? sourcePair.members.some((node) => (levels[node.id] ?? 0) >= node.maxLevel)
        : (levels[source.id] ?? 0) >= (target.column >= 5 ? 1 : source.maxLevel);
      const targetActive = targetPair
        ? targetPair.members.some((node) => (levels[node.id] ?? 0) > 0)
        : (levels[target.id] ?? 0) > 0;
      return [{ id: edgeKey, d: `M ${sourceX} ${sourceY} V ${midpoint} H ${targetX} V ${targetY}`, active: sourceActive && targetActive }];
    }),
  );

  return (
    <div
      className={section
        ? "relative grid h-[35rem] grid-rows-5"
        : "relative mx-auto hidden h-full min-h-0 max-w-[1120px] grid-rows-5 gap-1 lg:grid"}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {!section && <TalentTreeSections />}
      <TalentConnectorLines paths={paths} />
      {mutualPairs.map((pair) => <MutualMarker key={pair.id} pair={pair} levels={levels} layout={section ? "guide" : "desktop"} />)}
      {nodes.filter((node) => !node.isRoot).map((node) => {
        const pair = pairByNodeId.get(node.id);
        return renderNode(node, {
          gridColumn: (pair?.column ?? getDesktopColumn(node.column)) - offset,
          gridRow: node.phase - 1,
          transform: pair ? `translateX(${pair.members[0].id === node.id ? -pairOffset : pairOffset}%)` : undefined,
        });
      })}
    </div>
  );
}
