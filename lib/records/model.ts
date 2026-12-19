import { z } from "zod";
import { getLcMapImagePath } from "@/lib/lc-maps";

// 反重力 Android 的 MatchExportEntry。只接收战绩字段，整包备份中的账号凭证不属于此协议。
const number = z.number().int().nonnegative();
const ids = z.string().max(500).regex(/^\d+(\|\d+)*$/).nullish();
export const matchDetail = z.object({
  playerCount: number, isRogueMatch: z.boolean(), coin: number, bossDamage: number,
  mobDamage: number, teamBossDamage: number, rivalBossDamage: number,
  partitionCount: number, partitionTotalSec: number,
  weaponIds: ids, weaponQualities: ids, pluginIds: ids, pluginQualities: ids,
});
export const roomId = z.string().min(1).max(128).regex(/^[\w.:-]+$/);
export const entry = z.object({
  roomId,
  eventTime: z.string().max(64), eventTimeUnix: number.max(253402214399),
  startTime: z.string().max(64), durationSec: number, finished: z.boolean(),
  result: z.enum(["WIN", "LOSS", "UNFINISHED"]), mapId: number,
  mode: z.enum(["HUNT", "TOWER", "TIME_HUNT", "MECHA", "UNKNOWN"]),
  gameMode: number, modeType: number, subModeType: number,
  areaId: z.string().max(64), seasonId: z.string().max(64),
  score: number, kills: number, deaths: number, assists: number, rank: number,
  detail: matchDetail.nullish(),
}).refine(m => m.finished === (m.result !== "UNFINISHED"));

export type Match = z.infer<typeof entry>;
export type Mode = Match["mode"];
export const modes = { HUNT: "僵尸猎场", TOWER: "塔防", TIME_HUNT: "时空追猎", MECHA: "机甲战", UNKNOWN: "其他" };
export const outcomes = { WIN: "胜利", LOSS: "失败", UNFINISHED: "中途退出" };
const maps: Record<number, string> = {
  12: "黑暗复活节", 13: "樱之城", 14: "大都会", 15: "丛林魅影", 16: "昆仑神宫",
  17: "精绝古城", 18: "销金之城", 19: "樱之渊", 20: "朔望计划", 21: "冰点源起",
  22: "禁魔岛", 24: "大都会x灵笼", 30: "猎场-新手关", 112: "黑暗复活节",
  114: "大都会", 115: "冰点源起", 300: "空间站", 304: "20号星港", 306: "联盟大厦",
  308: "塔防-新手关", 309: "蔷薇庄园", 310: "失落游轮", 311: "银河战舰",
  321: "根除变异", 322: "夺回资料", 323: "猎杀南十字", 324: "追猎-新手关",
  424: "月海火线", 1000: "风暴峡谷", 1001: "风暴峡谷", 1002: "凯旋之地",
};
const difficulties: Record<number, string> = {
  0: "默认", 1: "引导", 2: "普通", 3: "困难", 4: "英雄", 5: "炼狱",
  6: "折磨", 7: "折磨", 8: "折磨", 9: "折磨", 10: "折磨", 11: "折磨",
  12: "挑战模式", 31: "挑战", 32: "练习", 33: "超限", 64: "最大值",
  66: "普通", 67: "困难", 68: "英雄", 69: "炼狱", 95: "挑战",
  130: "普通", 131: "困难", 132: "英雄", 133: "炼狱", 160: "训练场",
};
export const mapName = (id: number) => maps[id] ?? "地图 " + id;
export const mapArt = (id: number) => getLcMapImagePath(mapName(id));
export const difficulty = (m: Match) => difficulties[m.subModeType] ?? "难度 " + m.subModeType;
export const countable = (m: Match) => m.mode !== "MECHA" && m.mode !== "UNKNOWN";

export function matchTag(m: Match) {
  const d = m.detail;
  if (!d || d.bossDamage <= 0) return "";
  if (d.rivalBossDamage > 0 && d.bossDamage >= 2 * d.rivalBossDamage) return "带飞局";
  return d.teamBossDamage > 0 && d.bossDamage * 100 >= d.teamBossDamage * 40 ? "实力局" : "";
}

export function parseMatches(text: string): Match[] {
  const rows: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
  if (!Array.isArray(rows) || !rows.length || rows.length > 50000) {
    throw new Error("请选择包含 1 至 50000 场对局的战绩 JSON。");
  }
  return rows.map((row, i) => {
    const parsed = entry.safeParse(row);
    if (!parsed.success) throw new Error(`第 ${i + 1} 条战绩格式不符，请选择安卓版导出的战绩 JSON。`);
    return parsed.data;
  });
}

export function mergeMatches(old: Match[], rows: Match[]) {
  const byId = new Map(old.map(m => [m.roomId, m]));
  for (const m of rows) {
    byId.set(m.roomId, { ...m, detail: m.detail ?? byId.get(m.roomId)?.detail ?? null });
  }
  return [...byId.values()].sort((a, b) => b.eventTimeUnix - a.eventTimeUnix || b.roomId.localeCompare(a.roomId));
}

// 使用北京时间的自然日，独立于浏览器设置。
export const DAY = 86400;
export const dayNumber = (sec: number) => Math.floor((sec + 28800) / DAY);
export const dayLabel = (day: number) => new Date(day * DAY * 1000).toISOString().slice(0, 10);
export const monday = (day: number) => day - ((day + 3) % 7);
export const clockTime = (sec: number) => new Date((sec + 28800) * 1000).toISOString().slice(11, 16);
export const dateTime = (sec: number) => sec ? dayLabel(dayNumber(sec)).slice(5) + " " + clockTime(sec) : "时间未知";
export function duration(sec: number) {
  const hours = Math.floor(sec / 3600);
  const min = Math.floor(sec / 60) % 60;
  return hours ? `${hours} 小时 ${min} 分` : `${min} 分 ${String(sec % 60).padStart(2, "0")} 秒`;
}

export function amount(value: number | undefined, short = true) {
  if (value === undefined) return "—";
  if (short && value >= 100000000) return (value / 100000000).toFixed(2) + " 亿";
  if (short && value >= 10000) return (value / 10000).toFixed(1) + " 万";
  return value.toLocaleString("zh-CN");
}
export function percent(n: number, d: number) {
  return d > 0 ? Number((100 * n / d).toFixed(1)) + "%" : "—";
}

export function summarize(rows: Match[]) {
  let wins = 0, losses = 0, mvp = 0, seconds = 0, score = 0, kills = 0;
  let streak = 0, longest = 0, fastest = Infinity, winTime = 0;
  let boss = 0, coins = 0, details = 0, carry = 0, strong = 0;
  // 数据按时间倒序，未完成的局不打断连胜。
  for (const m of rows) {
    if (m.result === "WIN") {
      wins++;
      longest = Math.max(longest, ++streak);
      if (m.durationSec) fastest = Math.min(fastest, m.durationSec);
      winTime += m.durationSec;
    } else if (m.result === "LOSS") {
      losses++;
      streak = 0;
    }
    if (m.finished && m.rank === 1) mvp++;
    seconds += m.durationSec;
    score += m.score;
    kills += m.kills;
    if (m.detail) {
      boss += m.detail.bossDamage;
      coins += m.detail.coin;
      details++;
      if (matchTag(m) === "带飞局") carry++;
      if (matchTag(m) === "实力局") strong++;
    }
  }
  return {
    total: rows.length, wins, losses, mvp, longest, seconds, score, kills, details, carry, strong,
    rate: percent(wins, wins + losses), fastest: isFinite(fastest) ? duration(fastest) : "—",
    avgWinTime: wins ? duration(Math.round(winTime / wins)) : "—",
    avgBoss: details ? Math.round(boss / details) : undefined,
    avgCoins: details ? Math.round(coins / details) : undefined,
    avgScore: rows.length ? Math.round(score / rows.length) : undefined,
  };
}

export function groupMaps(rows: Match[]) {
  const groups = new Map<number, Match[]>();
  for (const m of rows) {
    const group = groups.get(m.mapId);
    if (group) group.push(m);
    else groups.set(m.mapId, [m]);
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length);
}

export type Equipment = { id: string; name: string; icon?: string; href: string };
export type Weapon = Equipment & { type?: number; ranged: boolean; skins: string[] };
export type Plugin = Equipment & { slot: number; types: number[]; names: string[]; selectable: boolean };
export type Catalog = { weapons: Weapon[]; plugins: Plugin[] };

export function candidates(catalog: Catalog, weapon: Weapon, slot: number) {
  return catalog.plugins.filter(p => p.slot === slot && p.selectable &&
    (p.names.length ? p.names.includes(weapon.name) : !p.types.length || (weapon.type !== undefined && p.types.includes(weapon.type))));
}
