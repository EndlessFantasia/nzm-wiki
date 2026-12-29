import snapshot from "@/data/tower-defense/technology.json";
import { NUM_MODIFIER_RESOLVER } from "@/lib/num-modifier-data";
import type { TechEffect, TechNode, TechTree } from "./trap-tech";

// Server only. Keep the full Modifier Lock out of the three client views.
// These checks apply to the reviewed TD rows, never to all B2/B4 modifiers.
type Evidence = {
  rows?: string[];
  flat?: number;
  targets?: number[];
  position?: string;
  cells?: number;
  affixCells?: number;
  duration?: number;
  affix?: number;
};
const percent = (n: number) => `${Number((100 * n).toFixed(4))}%`;

function resolveNode(node: typeof snapshot.nodes[number]): TechNode {
  const id = node.effect;
  const source: Evidence = snapshot.effects[id as keyof typeof snapshot.effects];
  function read(attribute: string, op = "B1", index = 0, coefficient = 0) {
    const key = source.rows?.[index];
    if (!key) throw new Error(`塔防科技 ${id} 缺少属性行`);
    const row = NUM_MODIFIER_RESOLVER.getRow(`lc:${key}`, `TDTechPointTable#${node.id}`);
    if (row.level !== 1 || row.attributeName !== attribute || row.operation !== op
        || row.coefficient !== coefficient || key !== `${row.id}_1_0`) {
      throw new Error(`请重新核验塔防科技 ${id} 的 ${key}`);
    }
    return row.baseValue;
  }
  function result(effect: TechEffect, value: number, description: string, times?: number): TechNode {
    if (!Number.isFinite(value)) throw new Error(`塔防科技 ${id} 缺少参数`);
    return {
      ...node, icon: `/webp/icons/tower-tech/${node.icon}.webp`, effect, description, value, times,
      targets: source.targets, position: source.position, cells: source.cells, affixCells: source.affixCells,
    };
  }
  const tech = (name: string, index = 0) => read(`GPAttributeSetTowerDefenseTech.${name}`, "B1", index);
  switch (id) {
    case "1505501006": case "1505501008": case "1505501009": case "1505501010":
    case "1505501027": case "1505501033": case "1505501060": case "1505501059": {
      const n = read("GPAttributeSetAttack.Attack", "B2");
      if (id === "1505501059") return result("conditional", n,
        `目标带有指定负面效果时，${source.cells} 格陷阱攻击力 +${percent(n)}。触发逆行条件（${source.affix}）时改为 ${source.affixCells} 格。`);
      const target = id === "1505501027" ? "智能枪塔" : id === "1505501033" ? "防空导弹"
        : id === "1505501060" ? "地刺、小型弹板、电击、毒刺、激光箭、泡泡陷阱和浮游雷"
        : `${source.position ?? "全部"}陷阱`;
      return result("attack", n, `${target}攻击力 +${percent(n)}。`);
    }
    case "1505501014": case "1505501069": {
      const n = read("GPAttributeSetHealth.MaxHealth", "B2");
      return result("health", n, `${source.cells ? "四格陷阱" : "自修复磁暴塔"}最大耐久 +${percent(n)}。`);
    }
    case "1505501019": {
      const n = tech("RepairTowerBaseFixAddRatio");
      return result("repair", n, `修理站维修效率 +${percent(n)}。`);
    }
    case "1505501037": {
      const times = tech("UpgradeTowerLevelLessCostTimes");
      const n = tech("UpgradeTowerLevelLessCostValue", 1);
      return result("upgrade", n, `每局前 ${times} 次升级陷阱各少花 ${n} 金币。`, times);
    }
    case "None": return result("cost", source.flat!, `建造每台陷阱少花 ${-source.flat!} 金币。`);
    case "1505990012": return result("poison", source.flat!, `毒刺持续伤害最多叠加 ${source.flat} 层。`);
    case "1505501056": case "1505501057": {
      const n = read("GPAttributeSetTower.AttackDurationRatio");
      return result("duration", n, source.position
        ? `墙壁陷阱攻击持续时间比例 +${percent(n)}。实际命中次数需另计。`
        : `死亡光线攻击持续时间比例 +${percent(n)}。目标尚未收录，天启和天网均不套用此效果。`);
    }
    case "1505501001": {
      const n = tech("ExtraCoin");
      return result("other", n, `初始金币 +${n}。`);
    }
    case "1505501002": case "1505501003": {
      const n = tech("AssistKillGoldAddRatio");
      return result("other", n, `基础助攻金币 +${percent(n)}。`);
    }
    case "1505990005": {
      const n = read("GPAttributeSetHealth.MaxHealth");
      return result("other", n, `角色生命上限 +${n}。`);
    }
    case "1505990006": {
      const n = read("GPAttributeSetShield.MaxShield");
      return result("other", n, `角色护盾上限 +${n}。`);
    }
    case "1505990008": {
      const n = tech("DestroyedTrapRefundCoinTimes");
      return result("other", n, `每回合前 ${n} 个被敌人摧毁的陷阱返还造价。`);
    }
    case "1505501055": {
      const n = read("GPAttributeSetTower.SilenceDurationRatio", "B1", 0, 1);
      return result("other", n, `陷阱受到的 EMP 持续时间修正 ${percent(n)}。`);
    }
    case "1505501058": {
      const n = read("GPAttributeSetSpeed.SpeedScale", "B4");
      return result("other", n, `激光箭命中飞行敌人后减速 ${source.duration} 秒。移速修正参数为 ${n}，最终减速幅度待实测。`);
    }
    case "1505501005": {
      const n = tech("RepairTowerAllPlayerExtraCoinAdd");
      return result("other", n, `修理站正在维修时，全员每秒获得 ${n} 金币。`);
    }
    case "1505501007": {
      const n = tech("TowerPlaceLimitAdd");
      return result("other", n, `可建造陷阱总数上限 +${n}。`);
    }
    default: throw new Error(`未核验的塔防科技 ${id}`);
  }
}

export const trapTechTree: TechTree = {
  season: snapshot.season,
  upgrades: snapshot.upgrades,
  nodes: snapshot.nodes.map(resolveNode),
};
