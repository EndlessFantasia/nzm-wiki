import type { BossDifficulty } from "@/types";

/** A single HP pool. Repeated instances and successive phases must never be summed. */
export type PlanHealth = {
  health: number;
  plan_id: number;
  plan_health: number;
  max_health: number;
  base_health?: number;
  source?: string;
};

export type AreaValue = PlanHealth | { health: number; archived: true };
export type AreaValues = Partial<Record<BossDifficulty, AreaValue>>;

export type AreaSupplement = {
  map: string;
  area: string;
  id: number;
  title: string;
  base?: number;
  values: AreaValues;
  origin: "boss" | "special" | "level" | "ability" | "plan";
  slug?: string;
  phase?: number;
  variant?: string;
};

export const UNCONFIRMED_AREA = "区域待核实";
export const JESS_STATUE_ID = 18422173;
export const JESS_HEALTH_RATIO = 0.03;

/** Source MonsterType still selects the attribute row. This is a display classification only. */
export const CATALOG_PROPS: Readonly<Record<number, string>> = {
  18803031: "拖拽",
  18803032: "空战",
  18804031: "投掷物",
  18808071: "投射物",
  18411073: "滚动",
  18411074: "召唤物",
  [JESS_STATUE_ID]: "随首领阶段变化",
};

export function sculptureHealth(bossHealth: number | undefined) {
  return bossHealth === undefined ? undefined : Math.round(bossHealth * JESS_HEALTH_RATIO);
}
