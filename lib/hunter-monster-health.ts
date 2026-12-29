import type { BossDifficulty } from "@/types";

export const MONSTER_KINDS = { normal: "普通", captain: "队长", elite: "精英" } as const;
export type MonsterKind = keyof typeof MONSTER_KINDS;
export interface MonsterAppearance {
  map: string;
  area: string;
  health: Partial<Record<BossDifficulty, number>>;
  /** Task plan IDs for evidenced appearances. An estimate has no monster row in that plan. */
  source_plans: Partial<Record<BossDifficulty, number>>;
  estimated?: BossDifficulty[];
}
export interface HunterMonster {
  slug: string;
  title: string;
  monster_id: number;
  kind: MonsterKind;
  image?: string;
  description: string;
  appearances: MonsterAppearance[];
}

export function hasMonsterAppearance(row: MonsterAppearance, difficulty: BossDifficulty) {
  return row.health[difficulty] != null || row.source_plans[difficulty] != null;
}

export function summarizeMonsterHealth(rows: MonsterAppearance[], difficulty: BossDifficulty) {
  const visible = rows.filter(row => hasMonsterAppearance(row, difficulty));
  const values = visible.flatMap(row => {
    const value = row.health[difficulty];
    return typeof value === "number" && Number.isFinite(value) ? [value] : [];
  });
  if (!values.length) return { label: "待核实", partial: false };
  const min = Math.min(...values);
  const max = Math.max(...values);
  const format = (n: number) => n.toLocaleString("zh-CN");
  return {
    label: min === max ? format(min) : `${format(min)}–${format(max)}`,
    partial: values.length < visible.length,
    estimated: visible.some(row => row.estimated?.includes(difficulty)),
  };
}
