import { z } from "zod";
import { LC_MAPS } from "@/lib/lc-maps";
import type { OfficialMap } from "./official";

// 反重力 Android 的 MatchExportEntry。只接收战绩字段，整包备份中的账号凭证不属于此协议。
const number = z.number().int().nonnegative();
const ids = z.string().max(500).regex(/^\d+(\|\d+)*$/).nullish();
const item = z.object({ id: number, quality: number, name: z.string().max(128) });
const loadout = z.array(item.extend({ plugins: z.array(item).max(32) })).max(32);
export type Loadout = z.infer<typeof loadout>;
const teamPlayer = z.object({
  isSelf: z.boolean(), rank: number, bossDamage: number, coin: number,
  battle: z.object({
    score: number.optional(), kills: number, deaths: number, assists: number, mobDamage: number, loadout,
    durationSec: number.optional(),
  }).optional(),
});
export const matchDetail = z.object({
  playerCount: number, isRogueMatch: z.boolean(), coin: number, bossDamage: number,
  mobDamage: number, teamBossDamage: number, rivalBossDamage: number,
  partitionCount: number, partitionTotalSec: number,
  weaponIds: ids, weaponQualities: ids, pluginIds: ids, pluginQualities: ids,
  // 旧缓存和 Android 导出只有汇总。不能用部分队员推算全队最高效率。
  players: z.array(teamPlayer).min(1).max(64).optional(),
  loadout: loadout.optional(),
  partitions: z.array(z.object({ id: z.string().max(32), seconds: number })).max(256).optional(),
}).refine(d => {
  if (!d.players) return true;
  const self = d.players.filter(p => p.isSelf);
  return d.players.length === d.playerCount && self.length === 1 &&
    self[0].coin === d.coin && self[0].bossDamage === d.bossDamage &&
    d.players.reduce((sum, p) => sum + p.bossDamage, 0) === d.teamBossDamage;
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
export type MatchDetail = z.infer<typeof matchDetail>;
export type Mode = Match["mode"];

export const modes: Record<Mode, string> = {
  HUNT: "僵尸猎场",
  TOWER: "塔防",
  TIME_HUNT: "时空追猎",
  MECHA: "机甲战",
  UNKNOWN: "其他",
};
export const COUNTABLE_MODES: readonly Mode[] = ["HUNT", "TOWER", "TIME_HUNT"];
export const outcomes = { WIN: "胜利", LOSS: "失败", UNFINISHED: "中途退出" } as const;
export const MECHA_TODAY_GOAL = 20;

const HUNT_MAP_IDS = new Set([12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 30, 112, 114, 115]);
const TOWER_MAP_IDS = new Set([300, 304, 306, 308, 309, 310, 311]);
const TIME_HUNT_MAP_IDS = new Set([321, 322, 323, 324, 424]);
const TOWER_HIDDEN_IDS = new Set([308]);

export function modeOfMapId(mapId: number): Mode {
  if (HUNT_MAP_IDS.has(mapId)) return "HUNT";
  if (TOWER_MAP_IDS.has(mapId)) return "TOWER";
  if (TIME_HUNT_MAP_IDS.has(mapId)) return "TIME_HUNT";
  if (mapId >= 1000) return "MECHA";
  return "UNKNOWN";
}

export function resolveMatchMode(mapId: number, fallback: Mode = "UNKNOWN"): Mode {
  const known = modeOfMapId(mapId);
  return known !== "UNKNOWN" ? known : fallback;
}

export function normalizeMatchMode(m: Match): Match {
  const mode = resolveMatchMode(m.mapId, m.mode);
  return mode === m.mode ? m : { ...m, mode };
}

const maps: Record<number, string> = {
  12: "黑暗复活节", 13: "樱之城", 14: "大都会", 15: "丛林魅影", 16: "昆仑神宫",
  17: "精绝古城", 18: "销金之城", 19: "樱之渊", 20: "朔望计划", 21: "冰点源起",
  22: "禁魔岛", 24: "大都会×灵笼", 30: "猎场-新手关", 112: "黑暗复活节",
  114: "大都会", 115: "冰点源起", 300: "空间站", 304: "20号星港", 306: "联盟大厦",
  308: "塔防-新手关", 309: "蔷薇庄园", 310: "失落游轮", 311: "银河战舰",
  321: "根除变异", 322: "夺回资料", 323: "猎杀南十字", 324: "追猎-新手关",
  424: "月海火线", 1000: "风暴峡谷", 1001: "风暴峡谷", 1002: "凯旋之地",
};

const EXTRA_MAP_ART: readonly (readonly [string, string])[] = [
  ["空间站", "/webp/images/records/maps/T_Bg_Loading_40.webp"],
  ["20号星港", "/webp/images/records/maps/T_Bg_Loading_22.webp"],
  ["联盟大厦", "/webp/images/records/maps/T_Bg_Loading_18.webp"],
  ["蔷薇庄园", "/webp/images/records/maps/T_Bg_Loading_50.webp"],
  ["失落游轮", "/webp/images/records/maps/T_Bg_Loading_62.webp"],
  ["银河战舰", "/webp/images/records/maps/T_Bg_Loading_70.webp"],
  ["根除变异", "/webp/images/records/maps/T_Bg_Loading_10.webp"],
  ["夺回资料", "/webp/images/records/maps/T_Bg_Loading_20.webp"],
  ["猎杀南十字", "/webp/images/records/maps/T_Bg_Loading_08.webp"],
  ["月海火线", "/webp/images/records/maps/T_Bg_Loading_68.webp"],
  ["风暴峡谷", "/webp/images/records/maps/T_Bg_Loading_51.webp"],
  ["凯旋之地", "/webp/images/records/maps/T_Bg_Loading_52.webp"],
];

const MAP_ART_BY_NAME = new Map<string, string>(EXTRA_MAP_ART);
for (const item of LC_MAPS) {
  MAP_ART_BY_NAME.set(item.name, item.image);
  for (const alias of item.aliases ?? []) {
    MAP_ART_BY_NAME.set(alias, item.image);
  }
}

// 官方 iSubModeType -> 原始难度名（对照 antigravitypanel-android GameModes.kt）
const RAW_DIFFICULTIES: Record<number, string> = {
  0: "默认", 1: "引导", 2: "普通", 3: "困难", 4: "英雄", 5: "炼狱",
  6: "折磨I", 7: "折磨II", 8: "折磨III", 9: "折磨IV", 10: "折磨V", 11: "折磨VI",
  12: "挑战模式", 31: "挑战", 32: "练习", 33: "超限", 64: "最大值",
  66: "普通", 67: "困难", 68: "英雄", 69: "炼狱", 95: "挑战",
  130: "普通", 131: "困难", 132: "英雄", 133: "炼狱", 160: "训练场",
};

const DIFFICULTY_WEIGHTS: Record<string, number> = {
  超限: 70, 挑战: 60, 折磨: 50, 炼狱: 40, 英雄: 30, 困难: 20, 普通: 10,
  练习: 5, 训练场: 5, 引导: 5, 新手关: 0, 默认: 0,
};

const MODE_DIFFICULTIES: Partial<Record<Mode, readonly string[]>> = {
  HUNT: ["超限", "折磨", "炼狱", "英雄", "困难", "普通"],
  TOWER: ["挑战", "折磨", "炼狱", "英雄", "困难", "普通", "练习", "新手关", "训练场"],
  TIME_HUNT: ["超限", "折磨", "炼狱", "英雄", "困难", "普通"],
};

const ALL_MODE_DIFFICULTIES: readonly string[] = [
  "超限", "挑战", "折磨", "炼狱", "英雄", "困难", "普通", "练习", "新手关", "训练场",
];

export const mapName = (id: number) => maps[id] ?? `地图 ${id}`;
export const mapArt = (id: number) => MAP_ART_BY_NAME.get(mapName(id)) ?? null;

export function difficultyRaw(subModeType: number): string {
  return RAW_DIFFICULTIES[subModeType] ?? `难度 ${subModeType}`;
}

export function difficultyGroup(name: string): string {
  if (name.startsWith("折磨")) return "折磨";
  if (name.startsWith("挑战")) return "挑战";
  return name;
}

export function difficultyBucket(subModeType: number, mode: Mode = "UNKNOWN"): string {
  const raw = RAW_DIFFICULTIES[subModeType];
  if (!raw) return `难度 ${subModeType}`;
  if (raw.startsWith("折磨")) return "折磨";
  if (raw === "挑战" || raw === "挑战模式") return "挑战";
  if (mode === "TOWER" && raw === "默认") return "挑战";
  return raw;
}

export const difficulty = (m: Pick<Match, "subModeType" | "mode">) => difficultyBucket(m.subModeType, m.mode);

export function difficultyRank(name: string): number {
  return DIFFICULTY_WEIGHTS[difficultyGroup(name)] ?? 999;
}

export function difficultyOptionsForMode(mode: Mode | null): readonly string[] {
  return (mode && MODE_DIFFICULTIES[mode]) || ALL_MODE_DIFFICULTIES;
}

export function difficultyMatches(m: Pick<Match, "subModeType" | "mode">, filter: string): boolean {
  const raw = difficultyRaw(m.subModeType);
  const bucket = difficultyBucket(m.subModeType, m.mode);
  if (raw === filter || bucket === filter) return true;
  return difficultyGroup(filter) === filter && difficultyGroup(raw) === filter;
}

export const countable = (m: Match) => m.mode !== "MECHA" && m.mode !== "UNKNOWN";

export function matchOutcomeLabel(m: Pick<Match, "mode" | "result" | "finished" | "rank">): string {
  if (m.mode === "MECHA") {
    if (!m.finished) return "中途退出";
    return m.rank > 0 ? `第 ${m.rank} 名` : "已完成";
  }
  return outcomes[m.result];
}

export function matchTag(m: Match): "" | "带飞局" | "实力局" {
  const d = m.detail;
  if (!d || d.bossDamage <= 0) return "";
  if (d.rivalBossDamage > 0 && d.bossDamage >= 2 * d.rivalBossDamage) return "带飞局";
  return d.teamBossDamage > 0 && d.bossDamage * 100 >= d.teamBossDamage * 40 ? "实力局" : "";
}

// ---------------- 双格式导入（Android MatchExportEntry + PC nzm_matches.json） ----------------

const lenientNum = z.union([z.number(), z.string()]).nullish().transform(v => {
  if (v === null || v === undefined || v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
});

const pcMatchRow = z.object({
  DsRoomId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  dtEventTime: z.string().max(64).default(""),
  dtGameStartTime: z.string().max(64).default(""),
  iMapId: lenientNum,
  iIsWin: lenientNum,
  iScore: lenientNum,
  iSubModeType: lenientNum,
  iKills: lenientNum,
  iDeaths: lenientNum,
  iAssists: lenientNum,
  iDuration: lenientNum,
  Rank: lenientNum,
  iFinTime: lenientNum,
  iGameMode: lenientNum,
  iModeType: lenientNum,
  AreaID: z.union([z.number(), z.string()]).nullish().transform(v => String(v ?? "")),
  SeasonId: z.union([z.number(), z.string()]).nullish().transform(v => String(v ?? "")),
});

function parseServerDateTime(text: string): number {
  const normalized = text.trim().replace(" ", "T");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(normalized)) return 0;
  const parsed = Date.parse(`${normalized}+08:00`);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed / 1000) : 0;
}

function findNestedMatchArray(root: unknown, depth = 6): unknown[] | null {
  if (Array.isArray(root)) return root;
  if (depth <= 0 || !root || typeof root !== "object") return null;
  const obj = root as Record<string, unknown>;
  // 明确拒绝含账号/凭证的整包备份对象
  if ("accounts" in obj || "credentials" in obj || "cookies" in obj) return null;
  for (const key of ["data", "result", "list", "gameList", "matches"]) {
    if (key in obj) {
      const found = findNestedMatchArray(obj[key], depth - 1);
      if (found) return found;
    }
  }
  return null;
}

function looksLikePcRow(item: unknown): boolean {
  return !!item && typeof item === "object" && "DsRoomId" in item;
}

export interface ParsedMatchesResult {
  matches: Match[];
  format: "android" | "pc";
  parsedCount: number;
}

export function parseMatchesWithInfo(text: string): ParsedMatchesResult {
  const rawRoot: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
  const rows = Array.isArray(rawRoot) ? rawRoot : findNestedMatchArray(rawRoot);
  if (!rows || !rows.length || rows.length > 50000) {
    throw new Error("请选择包含 1 至 50000 场对局的战绩 JSON（支持反重力 Android / PC 端导出）。");
  }

  if (looksLikePcRow(rows[0])) {
    const parsed: Match[] = [];
    for (let i = 0; i < rows.length; i++) {
      const result = pcMatchRow.safeParse(rows[i]);
      if (!result.success) {
        throw new Error(`第 ${i + 1} 条 PC 端战绩格式不符，请确认选择的是 nzm_matches.json。`);
      }
      const r = result.data;
      const id = String(r.DsRoomId);
      if (!id || id === "0") continue;
      const finished = r.iFinTime > 0;
      const matchResult: Match["result"] = !finished ? "UNFINISHED" : r.iIsWin === 1 ? "WIN" : "LOSS";
      parsed.push(entry.parse({
        roomId: id,
        eventTime: r.dtEventTime,
        eventTimeUnix: parseServerDateTime(r.dtEventTime),
        startTime: r.dtGameStartTime,
        durationSec: r.iDuration,
        finished,
        result: matchResult,
        mapId: r.iMapId,
        mode: modeOfMapId(r.iMapId),
        gameMode: r.iGameMode,
        modeType: r.iModeType,
        subModeType: r.iSubModeType,
        areaId: r.AreaID,
        seasonId: r.SeasonId,
        score: r.iScore,
        kills: r.iKills,
        deaths: r.iDeaths,
        assists: r.iAssists,
        rank: r.Rank,
        detail: null,
      }));
    }
    if (!parsed.length) throw new Error("未在文件中识别到有效对局。");
    return { matches: parsed, format: "pc", parsedCount: rows.length };
  }

  if (!Array.isArray(rawRoot)) {
    throw new Error("Android 战绩 JSON 应为对局数组，请勿选择整包备份。");
  }

  const parsed = rows.map((row, i) => {
    const result = entry.safeParse(row);
    if (!result.success) {
      throw new Error(`第 ${i + 1} 条战绩格式不符，请选择反重力导出的战绩 JSON。`);
    }
    return normalizeMatchMode(result.data);
  });
  return { matches: parsed, format: "android", parsedCount: rows.length };
}

export function parseMatches(text: string): Match[] {
  return parseMatchesWithInfo(text).matches;
}

export function mergeMatches(old: Match[], rows: Match[]) {
  const byId = new Map(old.map(m => [m.roomId, normalizeMatchMode(m)]));
  for (const raw of rows) {
    const m = normalizeMatchMode(raw);
    const cached = byId.get(m.roomId)?.detail;
    const detail = cached?.players && (!m.detail?.players || (cached.partitions && !m.detail.partitions))
      ? cached : m.detail ?? cached ?? null;
    byId.set(m.roomId, { ...m, detail });
  }
  return [...byId.values()].sort((a, b) => b.eventTimeUnix - a.eventTimeUnix || b.roomId.localeCompare(a.roomId));
}

// ---------------- 北京时间自然日与格式化 ----------------

export const DAY = 86400;
export const dayNumber = (sec: number) => Math.floor((sec + 28800) / DAY);
export const dayLabel = (day: number) => new Date(day * DAY * 1000).toISOString().slice(0, 10);
export const monday = (day: number) => day - ((day + 3) % 7);
export const clockTime = (sec: number) => new Date((sec + 28800) * 1000).toISOString().slice(11, 16);
export const dateTime = (sec: number) => sec ? `${dayLabel(dayNumber(sec)).slice(5)} ${clockTime(sec)}` : "时间未知";

export function duration(sec: number) {
  if (sec <= 0) return "—";
  const hours = Math.floor(sec / 3600);
  const min = Math.floor(sec / 60) % 60;
  return hours ? `${hours} 小时 ${min} 分` : `${min} 分 ${String(sec % 60).padStart(2, "0")} 秒`;
}

export function formatBriefingPlaytime(totalSeconds: number): string {
  if (totalSeconds <= 0) return "0 分";
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (hours > 0 && minutes > 0) return `${hours} 小时 ${minutes} 分`;
  if (hours > 0) return `${hours} 小时`;
  if (minutes === 0) return "不足 1 分";
  return `${minutes} 分`;
}

export function formatHourRange(hour: number | null): string {
  if (hour === null) return "—";
  const start = Math.max(0, Math.min(23, Math.trunc(hour)));
  const end = (start + 1) % 24;
  return `${String(start).padStart(2, "0")}:00 - ${String(end).padStart(2, "0")}:00`;
}

export function amount(value: number | undefined, short = true) {
  if (value === undefined) return "—";
  if (short && value >= 100000000) return `${(value / 100000000).toFixed(2)} 亿`;
  if (short && value >= 10000) return `${(value / 10000).toFixed(1)} 万`;
  return value.toLocaleString("zh-CN");
}

export function percent(n: number, d: number) {
  return d > 0 ? `${Number(((100 * n) / d).toFixed(1))}%` : "—";
}

export function coinPerMinute(coin: number, durationSec: number): string {
  if (coin <= 0 || durationSec <= 0) return "—";
  const val = (coin / 10000) / (durationSec / 60);
  return Number(val.toFixed(1)).toString();
}

export function economicConversion(bossDamage: number, coin: number): string {
  if (bossDamage <= 0 || coin <= 0) return "—";
  return Number((bossDamage / coin).toFixed(1)).toString();
}

// ---------------- 攻击力档位与综合分（对照 CompositeScore.kt） ----------------

export const ATTACK_TIER_MIN_COIN = 400;

const ATTACK_TIERS: readonly { minCoin: number; percent: number }[] = [
  { minCoin: 400, percent: 25 },
  { minCoin: 900, percent: 50 },
  { minCoin: 1500, percent: 75 },
  { minCoin: 2300, percent: 100 },
  { minCoin: 3300, percent: 125 },
  { minCoin: 4500, percent: 150 },
  { minCoin: 6000, percent: 175 },
  { minCoin: 7800, percent: 200 },
  { minCoin: 9900, percent: 225 },
  { minCoin: 12400, percent: 250 },
  { minCoin: 15300, percent: 275 },
  { minCoin: 18600, percent: 300 },
  { minCoin: 22400, percent: 325 },
  { minCoin: 26700, percent: 350 },
  { minCoin: 31500, percent: 375 },
  { minCoin: 36900, percent: 400 },
  { minCoin: 42900, percent: 425 },
  { minCoin: 49500, percent: 450 },
  { minCoin: 56900, percent: 475 },
  { minCoin: 65100, percent: 500 },
  { minCoin: 74300, percent: 550 },
  { minCoin: 84500, percent: 600 },
  { minCoin: 95900, percent: 650 },
  { minCoin: 108500, percent: 700 },
  { minCoin: 123500, percent: 750 },
  { minCoin: 143300, percent: 800 },
  { minCoin: 183100, percent: 1000 },
  { minCoin: 242900, percent: 1200 },
  { minCoin: 322700, percent: 1500 },
];

export function attackTierPercentOf(coin: number): number {
  for (let i = ATTACK_TIERS.length - 1; i >= 0; i--) {
    if (coin >= ATTACK_TIERS[i].minCoin) return ATTACK_TIERS[i].percent;
  }
  return ATTACK_TIERS[0].percent;
}

export function tierMultiplierText(tierPercent: number): string {
  const whole = Math.floor(tierPercent / 100);
  const rest = tierPercent % 100;
  if (rest === 0) return String(whole);
  return `${whole}.${String(rest).padStart(2, "0")}`.replace(/0+$/, "");
}

export interface CompositeScoreInput {
  bossDamage: number;
  coin: number;
}

export interface CompositeScoreBreakdown {
  bossDamage: number;
  coin: number;
  teamBossDamage: number;
  tierPercent: number;
  efficiency: number;
  maxEfficiency: number;
  damageShare: number;
  score: number | null;
}

export function computeCompositeScores(inputs: readonly CompositeScoreInput[]): CompositeScoreBreakdown[] {
  const teamBossDamage = inputs.reduce((sum, item) => sum + Math.max(0, item.bossDamage), 0);
  const efficiencies = inputs.map(item => {
    const tier = attackTierPercentOf(item.coin);
    return tier > 0 ? Math.max(0, item.bossDamage) / (tier / 100) : 0;
  });
  const maxEfficiency = efficiencies.length ? Math.max(...efficiencies) : 0;

  return inputs.map((item, i) => {
    const boss = Math.max(0, item.bossDamage);
    const damageShare = teamBossDamage > 0 ? boss / teamBossDamage : 0;
    const valid = item.bossDamage > 0 && item.coin > 0 && teamBossDamage > 0 && maxEfficiency > 0;
    const score = valid ? Math.sqrt(Math.max(0, damageShare * (efficiencies[i] / maxEfficiency))) : null;
    return {
      bossDamage: item.bossDamage,
      coin: item.coin,
      teamBossDamage,
      tierPercent: attackTierPercentOf(item.coin),
      efficiency: efficiencies[i],
      maxEfficiency,
      damageShare,
      score,
    };
  });
}

export interface SelfPerformanceBreakdown {
  tierPercent: number;
  tierMultiplier: string;
  efficiency: number;
  damageShare: number;
  conversion: string;
  cpm: string;
}

export function selfPerformanceOf(detail: MatchDetail, durationSec: number): SelfPerformanceBreakdown {
  const tierPercent = attackTierPercentOf(detail.coin);
  const efficiency = detail.bossDamage > 0 ? detail.bossDamage / (tierPercent / 100) : 0;
  const damageShare = detail.teamBossDamage > 0 ? detail.bossDamage / detail.teamBossDamage : 0;
  return {
    tierPercent,
    tierMultiplier: tierMultiplierText(tierPercent),
    efficiency,
    damageShare,
    conversion: economicConversion(detail.bossDamage, detail.coin),
    cpm: coinPerMinute(detail.coin, durationSec),
  };
}

// ---------------- 聚合统计、官方赛季地图分布与每日简报 ----------------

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
    avgDuration: rows.length ? Math.round(seconds / rows.length) : undefined,
  };
}

export function mechaCountOnDay(matches: readonly Match[], day: number): number {
  return matches.filter(m => m.finished && m.mode === "MECHA" && dayNumber(m.eventTimeUnix) === day).length;
}

export function recentHuntStats(matches: Match[]) {
  const recent = matches.filter(m => m.mode === "HUNT" && m.finished).slice(0, 5);
  const summary = summarize(recent);
  let mvp = 0, score = 0, seconds = 0, timed = 0, boss = 0, coins = 0;
  for (const m of recent) {
    const team = m.detail?.players;
    const self = team?.find(p => p.isSelf)?.battle;
    const selfScore = self?.score;
    const best = team && selfScore !== undefined && team.every(p => p.battle?.score !== undefined)
      ? selfScore > 0 && team.every(p => (p.battle?.score ?? 0) <= selfScore)
      : m.rank === 1;
    if (best) mvp++;
    score += selfScore ?? m.score;
    const elapsed = self?.durationSec ?? m.durationSec;
    if (elapsed > 0) {
      seconds += elapsed;
      timed++;
    }
    boss += m.detail?.bossDamage ?? 0;
    coins += m.detail?.coin ?? 0;
  }
  return { ...summary, recent, mvp, score, seconds,
    avgScore: recent.length ? Math.floor(score / recent.length) : undefined,
    avgBoss: summary.details ? Math.floor(boss / summary.details) : undefined,
    avgCoins: summary.details ? Math.floor(coins / summary.details) : undefined,
    avgDuration: timed ? Math.floor(seconds / timed) : undefined,
    avgTime: timed ? duration(Math.floor(seconds / timed)) : "—",
  };
}

export function findPreviousSameRun(matches: readonly Match[], target: Match): Match | null {
  if (!countable(target) || target.result !== "WIN" || target.durationSec <= 0) return null;
  // 列表筛选会合并折磨 I 至 VI，通关用时按实际难度比较。
  const level = difficultyRaw(target.subModeType);
  let best: Match | null = null;
  for (const m of matches) {
    if (m.roomId === target.roomId || m.result !== "WIN" || m.durationSec <= 0) continue;
    if (m.mode !== target.mode || m.mapId !== target.mapId || difficultyRaw(m.subModeType) !== level) continue;
    if (m.eventTimeUnix <= 0 || m.eventTimeUnix >= target.eventTimeUnix) continue;
    if (!best || m.eventTimeUnix > best.eventTimeUnix) best = m;
  }
  return best;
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

export interface MapSeasonDef {
  key: string;
  title: string;
  mapIds: readonly number[];
}

export const HUNT_SEASON_ORDER: readonly MapSeasonDef[] = [
  { key: "S4", title: "S4 赛季", mapIds: [20, 22, 24] },
  { key: "S3", title: "S3 赛季", mapIds: [18, 15] },
  { key: "S2", title: "S2 赛季", mapIds: [19, 13] },
  { key: "S1", title: "S1 赛季", mapIds: [16, 17] },
  { key: "S0", title: "S0 赛季", mapIds: [12, 14, 21] },
];

export const TOWER_SEASON_ORDER: readonly MapSeasonDef[] = [
  { key: "S4", title: "S4 赛季", mapIds: [311] },
  { key: "S3", title: "S3 赛季", mapIds: [310] },
  { key: "S2", title: "S2 赛季", mapIds: [309] },
  { key: "S1", title: "S1 赛季", mapIds: [306] },
  { key: "S0", title: "S0 赛季", mapIds: [300, 304] },
];

const TIME_HUNT_DISPLAY_IDS: readonly number[] = [323, 322, 321];

export const HUNT_SCORE_WEIGHTS: Record<string, number> = {
  英雄: 1,
  炼狱: 2,
  超限: 3,
  折磨: 4,
};

export function seasonDefsForMode(mode: Mode): readonly MapSeasonDef[] {
  if (mode === "HUNT") return HUNT_SEASON_ORDER;
  if (mode === "TOWER") return TOWER_SEASON_ORDER;
  return [];
}

export interface MapDifficultyStat {
  name: string;
  total: number;
  wins: number;
  losses: number;
  fastest: string;
  avgScore: number | undefined;
}

export interface MapEntryStat {
  official?: OfficialMap;
  mapId: number;
  name: string;
  mode: Mode;
  matches: Match[];
  total: number;
  wins: number;
  losses: number;
  winRateNum: number;
  winRateText: string;
  fastest: string;
  huntScore: number;
  byDifficulty: MapDifficultyStat[];
}

export interface MapSeasonSection {
  key: string;
  title: string;
  entries: MapEntryStat[];
}

function buildMapEntry(mapId: number, mode: Mode, matches: Match[]): MapEntryStat {
  const s = summarize(matches);
  const byDiffMap = new Map<string, Match[]>();
  for (const m of matches) {
    const key = difficultyBucket(m.subModeType, mode);
    const list = byDiffMap.get(key);
    if (list) list.push(m);
    else byDiffMap.set(key, [m]);
  }
  const byDifficulty = [...byDiffMap.entries()]
    .map(([name, list]) => {
      const ds = summarize(list);
      return {
        name,
        total: list.length,
        wins: ds.wins,
        losses: ds.losses,
        fastest: ds.fastest,
        avgScore: ds.avgScore,
      };
    })
    .sort((a, b) => difficultyRank(a.name) - difficultyRank(b.name) || a.name.localeCompare(b.name));

  const huntScore = mode === "HUNT"
    ? byDifficulty.reduce((acc, item) => acc + (HUNT_SCORE_WEIGHTS[item.name] ?? 0) * item.wins, 0)
    : 0;
  const finished = s.wins + s.losses;

  return {
    mapId,
    name: mapName(mapId),
    mode,
    matches,
    total: matches.length,
    wins: s.wins,
    losses: s.losses,
    winRateNum: finished > 0 ? Math.round((s.wins * 100) / finished) : 0,
    winRateText: s.rate,
    fastest: s.fastest,
    huntScore,
    byDifficulty,
  };
}

export function buildSeasonMapDistribution(
  mode: Mode,
  allMatches: readonly Match[],
  selectedSeasons: readonly string[] | null = null,
  hideZero = false,
  official: readonly OfficialMap[] = [],
): { sections: MapSeasonSection[]; difficultyColumns: string[]; totalHuntScore: number } {
  const modeMatches = allMatches.filter(m => m.mode === mode);
  const byMapId = new Map<number, Match[]>();
  for (const m of modeMatches) {
    const list = byMapId.get(m.mapId);
    if (list) list.push(m);
    else byMapId.set(m.mapId, [m]);
  }

  const byOfficialId = new Map(official.filter(row => row.mode === mode).map(row => [row.mapId, row]));
  const build = (id: number) => {
    const entry = buildMapEntry(id, mode, byMapId.get(id) ?? []);
    const server = byOfficialId.get(id);
    if (!server) return entry;
    entry.official = server;
    entry.name = server.name;
    if (mode === "HUNT" && Object.keys(server.counts).length) {
      entry.huntScore = Object.entries(server.counts).reduce((sum, [name, n]) =>
        sum + (HUNT_SCORE_WEIGHTS[name] ?? 0) * n, 0);
    }
    return entry;
  };
  const show = (e: MapEntryStat) => !hideZero || (e.official?.clears ?? e.total) > 0;
  const seasonDefs = seasonDefsForMode(mode);
  const covered = new Set<number>();
  const sections: MapSeasonSection[] = [];

  if (seasonDefs.length > 0) {
    for (const def of seasonDefs) {
      for (const id of def.mapIds) covered.add(id);
    }
    for (const def of seasonDefs) {
      if (selectedSeasons !== null && !selectedSeasons.includes(def.key)) continue;
      const entries = def.mapIds
        .map(build).filter(show);
      if (entries.length > 0) sections.push({ key: def.key, title: def.title, entries });
    }
  } else {
    const ids = mode === "TIME_HUNT" ? TIME_HUNT_DISPLAY_IDS : [...byMapId.keys()];
    for (const id of ids) covered.add(id);
    const entries = ids
      .map(build).filter(show);
    if (entries.length > 0) sections.push({ key: mode, title: "", entries });
  }

  const leftovers = [...new Set([...byMapId.keys(), ...byOfficialId.keys()])]
    .filter(id => !covered.has(id) && !(mode === "TOWER" && (TOWER_HIDDEN_IDS.has(id) || mapName(id).includes("新手关"))))
    .map(build).filter(show);
  if (leftovers.length > 0) {
    sections.push({ key: "other", title: "其他地图", entries: leftovers });
  }

  const allEntries = sections.flatMap(sec => sec.entries);
  const colSet = new Set<string>();
  for (const entryItem of allEntries) {
    for (const name of Object.keys(entryItem.official?.counts ?? {})) colSet.add(name);
    for (const diff of entryItem.byDifficulty) colSet.add(diff.name);
  }
  const fallbackCols = mode === "HUNT"
    ? ["英雄", "炼狱", "折磨", "超限"]
    : mode === "TOWER"
      ? ["普通", "困难", "英雄", "炼狱", "挑战"]
      : ["普通", "困难", "英雄", "炼狱"];
  const difficultyColumns = (colSet.size > 0 ? [...colSet] : fallbackCols)
    .sort((a, b) => difficultyRank(a) - difficultyRank(b) || a.localeCompare(b));

  const totalHuntScore = allEntries.reduce((sum, e) => sum + e.huntScore, 0);
  return { sections, difficultyColumns, totalHuntScore };
}

export interface DailyBriefingData {
  day: number;
  matchesAsc: Match[];
  winCount: number;
  lossCount: number;
  unfinishedCount: number;
  playtimeSec: number;
  activeHour: number | null;
  peakHourCount: number;
  hourCounts: number[];
  modeCounts: { mode: Mode; label: string; count: number }[];
  topMode: { mode: Mode; label: string; count: number } | null;
  mvpCount: number;
  longestWinStreak: number;
  topMapId: number | null;
  strongCount: number;
  carryCount: number;
  detailCount: number;
}

export function buildDailyBriefing(matches: readonly Match[], day: number): DailyBriefingData {
  const matchesAsc = matches
    .filter(m => dayNumber(m.eventTimeUnix) === day && countable(m))
    .slice()
    .sort((a, b) => a.eventTimeUnix - b.eventTimeUnix || a.roomId.localeCompare(b.roomId));

  const hourCounts = Array<number>(24).fill(0);
  const modeMap = new Map<Mode, number>(COUNTABLE_MODES.map(m => [m, 0]));
  const mapCounts = new Map<number, number>();

  let winCount = 0;
  let lossCount = 0;
  let unfinishedCount = 0;
  let playtimeSec = 0;
  let mvpCount = 0;
  let streak = 0;
  let longestWinStreak = 0;
  let strongCount = 0;
  let carryCount = 0;
  let detailCount = 0;

  for (const m of matchesAsc) {
    playtimeSec += m.durationSec;
    const h = Number(clockTime(m.eventTimeUnix).slice(0, 2));
    if (h >= 0 && h < 24) hourCounts[h]++;
    modeMap.set(m.mode, (modeMap.get(m.mode) ?? 0) + 1);
    mapCounts.set(m.mapId, (mapCounts.get(m.mapId) ?? 0) + 1);
    if (m.finished && m.rank === 1) mvpCount++;
    if (m.finished) {
      if (m.result === "WIN") {
        winCount++;
        streak++;
        if (streak > longestWinStreak) longestWinStreak = streak;
      } else {
        lossCount++;
        streak = 0;
      }
    } else {
      unfinishedCount++;
    }
    if (m.detail) {
      detailCount++;
      const t = matchTag(m);
      if (t === "带飞局") carryCount++;
      else if (t === "实力局") strongCount++;
    }
  }

  const peakHourCount = Math.max(0, ...hourCounts);
  const activeHour = peakHourCount > 0 ? hourCounts.indexOf(peakHourCount) : null;
  const modeCounts = COUNTABLE_MODES.map(mode => ({ mode, label: modes[mode], count: modeMap.get(mode) ?? 0 }));
  const maxMode = Math.max(0, ...modeCounts.map(item => item.count));
  const topMode = maxMode > 0 ? modeCounts.find(item => item.count === maxMode) ?? null : null;

  let topMapId: number | null = null;
  let topMapCount = 0;
  for (const [id, c] of mapCounts) {
    if (c > topMapCount) {
      topMapCount = c;
      topMapId = id;
    }
  }

  return {
    day,
    matchesAsc,
    winCount,
    lossCount,
    unfinishedCount,
    playtimeSec,
    activeHour,
    peakHourCount,
    hourCounts,
    modeCounts,
    topMode,
    mvpCount,
    longestWinStreak,
    topMapId,
    strongCount,
    carryCount,
    detailCount,
  };
}

// ---------------- 导出序列化（兼容 Android MatchExport.kt） ----------------

const CSV_COLUMNS: readonly { header: string; value: (m: Match) => unknown }[] = [
  { header: "room_id", value: m => m.roomId },
  { header: "event_time", value: m => m.eventTime },
  { header: "event_time_unix", value: m => m.eventTimeUnix },
  { header: "start_time", value: m => m.startTime },
  { header: "duration_sec", value: m => m.durationSec },
  { header: "finished", value: m => m.finished },
  { header: "result", value: m => m.result },
  { header: "map_id", value: m => m.mapId },
  { header: "mode", value: m => m.mode },
  { header: "game_mode", value: m => m.gameMode },
  { header: "mode_type", value: m => m.modeType },
  { header: "sub_mode_type", value: m => m.subModeType },
  { header: "area_id", value: m => m.areaId },
  { header: "season_id", value: m => m.seasonId },
  { header: "score", value: m => m.score },
  { header: "kills", value: m => m.kills },
  { header: "deaths", value: m => m.deaths },
  { header: "assists", value: m => m.assists },
  { header: "rank", value: m => m.rank },
  { header: "detail_player_count", value: m => m.detail?.playerCount ?? "" },
  { header: "detail_is_rogue", value: m => m.detail?.isRogueMatch ?? "" },
  { header: "detail_coin", value: m => m.detail?.coin ?? "" },
  { header: "detail_boss_damage", value: m => m.detail?.bossDamage ?? "" },
  { header: "detail_mob_damage", value: m => m.detail?.mobDamage ?? "" },
  { header: "detail_team_boss_damage", value: m => m.detail?.teamBossDamage ?? "" },
  { header: "detail_rival_boss_damage", value: m => m.detail?.rivalBossDamage ?? "" },
  { header: "detail_partition_count", value: m => m.detail?.partitionCount ?? "" },
  { header: "detail_partition_total_sec", value: m => m.detail?.partitionTotalSec ?? "" },
  { header: "detail_weapon_ids", value: m => m.detail?.weaponIds ?? "" },
  { header: "detail_weapon_qualities", value: m => m.detail?.weaponQualities ?? "" },
  { header: "detail_plugin_ids", value: m => m.detail?.pluginIds ?? "" },
  { header: "detail_plugin_qualities", value: m => m.detail?.pluginQualities ?? "" },
];

export function serializeMatchesCsv(rows: readonly Match[]): string {
  const escapeCell = (value: unknown) => {
    const raw = String(value ?? "");
    const safe = /^\s*[=+@-]/.test(raw) ? `'${raw}` : raw;
    if (!/[",\n\r]/.test(safe)) return safe;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const header = CSV_COLUMNS.map(c => c.header).join(",");
  const lines = rows.map(row => CSV_COLUMNS.map(c => escapeCell(c.value(row))).join(","));
  return `${header}\n${lines.join("\n")}\n`;
}

export function exportFileName(csv: boolean, nowSec = Math.floor(Date.now() / 1000)): string {
  const dateKey = dayLabel(dayNumber(nowSec)).replaceAll("-", "");
  return `matches_${dateKey}.${csv ? "csv" : "json"}`;
}

export type Equipment = { id: string; name: string; icon?: string; href: string };
export type Weapon = Equipment & { type?: number; ranged: boolean; skins: string[] };
export type Plugin = Equipment & { slot: number; types: number[]; names: string[]; selectable: boolean };
export type Catalog = { weapons: Weapon[]; plugins: Plugin[] };

export function candidates(catalog: Catalog, weapon: Weapon, slot: number) {
  return catalog.plugins.filter(p => p.slot === slot && p.selectable &&
    (p.names.length ? p.names.includes(weapon.name) : !p.types.length || (weapon.type !== undefined && p.types.includes(weapon.type))));
}
