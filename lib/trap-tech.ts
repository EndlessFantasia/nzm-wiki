import type { TrapData as Trap } from "./trap-schema";

export type TechEffect = "attack" | "conditional" | "health" | "repair" | "cost" | "upgrade"
  | "poison" | "duration" | "other";

export interface TechNode {
  id: number;
  branch: number;
  step: number;
  size: number;
  name: string;
  minimum: number;
  previous: number;
  cost: number;
  icon: string;
  description: string;
  effect: TechEffect;
  value: number;
  times?: number;
  position?: string;
  targets?: number[];
  cells?: number;
  affixCells?: number;
}

export interface TechTree {
  season: number;
  nodes: TechNode[];
  upgrades: number[];
}

export const BRANCHES = ["通用", "主力", "辅助"] as const;

export function canLearn(node: TechNode, learned: ReadonlySet<number>) {
  return (!node.previous || learned.has(node.previous)) && learned.size >= node.minimum;
}

// Replay only reachable nodes. Removing a prerequisite can also invalidate
// another branch's total-point gate. Simultaneously counting all saved nodes
// would let two locked branches satisfy each other's requirements.
export function restoreTech(tree: TechTree, saved: unknown): Set<number> {
  const wanted = new Set(Array.isArray(saved) ? saved : []);
  const learned = new Set<number>();
  let previousSize: number;
  do {
    previousSize = learned.size;
    for (const node of tree.nodes) {
      if (wanted.has(node.id) && canLearn(node, learned)) learned.add(node.id);
    }
  } while (learned.size !== previousSize);
  return learned;
}

export function toggleTech(tree: TechTree, learned: ReadonlySet<number>, node: TechNode) {
  const next = new Set(learned);
  if (next.delete(node.id)) return restoreTech(tree, [...next]);
  if (canLearn(node, next)) next.add(node.id);
  return next;
}

export interface TechConditions {
  debuffed?: boolean;
  reverse?: boolean;
  firstUpgrades?: boolean;
}

export function applicableTech(trap: Trap, selected: TechNode[], conditions: TechConditions) {
  const profile = trap.profile;
  if (!profile) return [];
  return selected.filter(node => {
    if (node.effect === "other") return false;
    if (node.position && node.position !== trap.position) return false;
    if (node.targets && !node.targets.includes(profile.tower)) return false;
    const cells = conditions.reverse && node.affixCells ? node.affixCells : node.cells;
    if (cells && cells !== Number(trap.area[0]) ** 2) return false;
    if (node.effect === "conditional" && !conditions.debuffed) return false;
    if (node.effect === "upgrade" && !conditions.firstUpgrades) return false;
    if (node.effect === "repair") return profile.model.kind === "repair";
    if (node.effect === "health" && !profile.hp) return false;
    if (node.effect === "attack" || node.effect === "conditional") return profile.basis !== "辅助";
    return true;
  });
}

export function techSum(nodes: TechNode[], effect: TechEffect) {
  return nodes.reduce((sum, node) => sum + (node.effect === effect ? node.value : 0), 0);
}

export function trapCosts(trap: Trap, level: number, upgrades: number[], nodes: TechNode[]) {
  const saving = nodes.find(node => node.effect === "upgrade");
  const fees = [Math.max(0, trap.price + techSum(nodes, "cost")), ...upgrades.map((fee, index) =>
    Math.max(0, fee - (saving && index < (saving.times ?? 0) ? saving.value : 0)))];
  return { current: fees[level - 1], total: fees.slice(0, level).reduce((a, b) => a + b, 0) };
}
