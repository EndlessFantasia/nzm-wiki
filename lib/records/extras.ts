import { z } from "zod";
import { DAY, dayLabel, dayNumber, monday, type MapSeasonSection } from "./model";

export const FIRST_WIN_CHEST_LIMIT = 7;
export const CHEST_REFILL_HOUR = 5;

const nonNegInt = z.number().int().nonnegative();

// 仅接受安全的 https 图片地址（官方腾讯头像/图标链接若为 http 自动升 https）。
export function safeHttpsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const upgraded = /^http:\/\//i.test(trimmed) ? `https://${trimmed.slice(7)}` : trimmed;
  try {
    const parsed = new URL(upgraded);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

// 官方接口昵称与头像存在 1~2 层 URL 编码，循环解码至稳定（最多 3 轮），遇到异常 % 保持原样。
export function percentDecode(raw: string): string {
  let current = raw;
  for (let i = 0; i < 3; i++) {
    if (!current.includes("%")) return current;
    try {
      const next = decodeURIComponent(current);
      if (next === current) return current;
      current = next;
    } catch {
      return current;
    }
  }
  return current;
}

export const officialProfileSchema = z.object({
  nickname: z.string().max(120),
  avatarUrl: z.string().max(1000),
  seasonLevel: nonNegInt,
});
export type OfficialProfile = z.infer<typeof officialProfileSchema>;

export const activityEventSchema = z.object({
  title: z.string().min(1).max(200),
  startSec: nonNegInt,
  endSec: nonNegInt,
  description: z.string().max(1000),
  extParam: z.string().max(200),
});
export type ActivityEvent = z.infer<typeof activityEventSchema>;

export const mapDropItemSchema = z.object({
  id: nonNegInt,
  mapId: nonNegInt,
  itemId: z.string().max(120),
  name: z.string().max(120),
  quality: nonNegInt,
  icon: z.string().max(1000),
  sort: nonNegInt,
  owned: z.boolean(),
});
export type MapDropItem = z.infer<typeof mapDropItemSchema>;

export const goldenDropSchema = z.object({
  goodsId: z.string().max(64),
  itemName: z.string().max(120),
  quality: nonNegInt,
  iconUrl: z.string().max(1000),
  dropTime: z.string().max(64),
  dropTimestamp: nonNegInt,
  dungeonId: nonNegInt,
  dungeonName: z.string().max(120),
  mapId: nonNegInt,
  subModeType: z.string().max(64),
  isFirstDrop: z.boolean(),
});
export type GoldenDrop = z.infer<typeof goldenDropSchema>;

export interface AccountExtras {
  syncedAt?: number;
  profile?: OfficialProfile;
  firstWinCount?: number | null;
  firstWinAt?: number;
  activities?: ActivityEvent[];
  collections?: Record<string, MapDropItem[]>;
  collectionsLoaded?: boolean;
  collectionsAt?: number;
  goldenDrops?: GoldenDrop[];
  goldenDropsTotal?: number;
  goldenDropsLoaded?: boolean;
  goldenDropsAt?: number;
}

export interface PendantItem {
  name: string;
  icon: string;
  pic: string;
  owned: boolean;
}

// ---------------- 每日首胜宝箱（北京时间 05:00 刷新） ----------------

export function chestRefillSecondsLeft(nowSec: number): number {
  const bjSec = nowSec + 8 * 3600;
  const secOfDay = ((bjSec % DAY) + DAY) % DAY;
  const target = CHEST_REFILL_HOUR * 3600;
  return secOfDay < target ? target - secOfDay : DAY - secOfDay + target;
}

export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

// 上周周日（北京时间 yyyyMMdd），用于 weekly.report.overview 补齐周报赛季等级。
export function lastWeekSundayDateKey(nowSec: number): string {
  const lastSun = monday(dayNumber(nowSec)) - 1;
  return dayLabel(lastSun).replaceAll("-", "");
}

// ---------------- 活动日历解析（对照 ActivityCalendar.kt） ----------------

function parseServerDate(year: number, month: number, day: number): number {
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T00:00:00+08:00`;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
}

function parseServerTimestamp(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  if (/^\d{9,13}$/.test(trimmed)) {
    const n = Number(trimmed);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return trimmed.length >= 12 ? Math.floor(n / 1000) : Math.floor(n);
  }
  const normalized = trimmed.replace(" ", "T");
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(normalized)) {
    const ms = Date.parse(`${normalized}+08:00`);
    return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  }
  const m = /^(\d{4})[-./年](\d{1,2})[-./月](\d{1,2})/.exec(trimmed);
  if (m) return parseServerDate(Number(m[1]), Number(m[2]), Number(m[3]));
  return 0;
}

function currentBeijingYear(nowSec = Math.floor(Date.now() / 1000)): number {
  return Number(dayLabel(dayNumber(nowSec)).slice(0, 4));
}

function parsePeriod(text: string, nowSec?: number): [number, number] {
  if (!text.trim()) return [0, 0];
  const fullHits: number[] = [];
  for (const m of text.matchAll(/(\d{4})\s*[-./年]\s*(\d{1,2})\s*[-./月]\s*(\d{1,2})/g)) {
    const sec = parseServerDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (sec > 0) fullHits.push(sec);
  }
  if (fullHits.length >= 2) return [fullHits[0], fullHits[1]];
  if (fullHits.length === 1) return [fullHits[0], 0];

  const year = currentBeijingYear(nowSec);
  const shortHits: number[] = [];
  for (const m of text.matchAll(/(\d{1,2})\s*[-./月]\s*(\d{1,2})/g)) {
    const sec = parseServerDate(year, Number(m[1]), Number(m[2]));
    if (sec > 0) shortHits.push(sec);
  }
  if (shortHits.length >= 2) return [shortHits[0], shortHits[1]];
  if (shortHits.length === 1) return [shortHits[0], 0];
  return [0, 0];
}

function readText(obj: Record<string, unknown>, key: string): string {
  const val = obj[key];
  if (typeof val !== "string" && typeof val !== "number") return "";
  const text = String(val).trim();
  return text && text !== "null" ? text : "";
}

function parseOfficialCalendar(root: unknown, nowSec?: number): ActivityEvent[] {
  if (!root || typeof root !== "object" || Array.isArray(root)) return [];
  const node = (root as Record<string, unknown>).rilipeizhi;
  const list = Array.isArray(node)
    ? node
    : node && typeof node === "object" && Array.isArray((node as Record<string, unknown>).data)
      ? (node as { data: unknown[] }).data
      : null;
  if (!list) return [];

  const seen = new Set<string>();
  const out: ActivityEvent[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const title = readText(obj, "title");
    if (!title) continue;
    const extParam = readText(obj, "extParam");
    const [startSec, endSec] = parsePeriod(extParam, nowSec);
    const key = `${title}|${startSec}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      title: title.slice(0, 200),
      description: readText(obj, "desc").slice(0, 1000),
      extParam: extParam.slice(0, 200),
      startSec,
      endSec,
    });
  }
  return out;
}

const TITLE_KEYS = ["title", "name", "activityName", "activityTitle", "content"];
const START_KEYS = ["startTime", "start", "beginTime", "begin", "startDate", "sTime"];
const END_KEYS = ["endTime", "end", "finishTime", "finish", "endDate", "eTime"];
const DESC_KEYS = ["description", "desc", "detail", "content", "remark"];

function parseLooseCalendar(root: unknown): ActivityEvent[] {
  const objs: Record<string, unknown>[] = [];
  function walk(node: unknown, depth: number) {
    if (depth > 6 || !node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const child of node) walk(child, depth + 1);
      return;
    }
    const rec = node as Record<string, unknown>;
    objs.push(rec);
    for (const val of Object.values(rec)) walk(val, depth + 1);
  }
  walk(root, 0);

  const seen = new Set<string>();
  const out: ActivityEvent[] = [];
  for (const obj of objs) {
    const title = TITLE_KEYS.map(k => readText(obj, k)).find(v => v && !v.startsWith("{") && !v.startsWith("[")) ?? "";
    if (!title) continue;
    const startSec = START_KEYS.map(k => parseServerTimestamp(readText(obj, k))).find(v => v > 0) ?? 0;
    if (!startSec) continue;
    const endSec = END_KEYS.map(k => parseServerTimestamp(readText(obj, k))).find(v => v > 0) ?? startSec;
    const key = `${title}|${startSec}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const desc = DESC_KEYS.map(k => readText(obj, k)).find(v => v && v !== title && !v.startsWith("{") && !v.startsWith("[")) ?? "";
    out.push({
      title: title.slice(0, 200),
      description: desc.slice(0, 1000),
      extParam: "",
      startSec,
      endSec,
    });
  }
  return out;
}

export function parseCalendar(content: unknown, nowSec?: number): ActivityEvent[] {
  if (content === null || content === undefined) return [];
  if (typeof content === "string") {
    const text = content.trim();
    if (!text.startsWith("{") && !text.startsWith("[")) return [];
    try {
      const parsed: unknown = JSON.parse(text);
      const exact = parseOfficialCalendar(parsed, nowSec);
      return exact.length ? exact : parseLooseCalendar(parsed);
    } catch {
      return [];
    }
  }
  const exact = parseOfficialCalendar(content, nowSec);
  return exact.length ? exact : parseLooseCalendar(content);
}

export function upcomingActivities(events: readonly ActivityEvent[], nowSec: number): ActivityEvent[] {
  return events
    .filter(e => e.endSec <= 0 || e.endSec + DAY > nowSec)
    .slice()
    .sort((a, b) => a.startSec - b.startSec || a.title.localeCompare(b.title));
}

export function soonestActivities(events: readonly ActivityEvent[], limit = 3): ActivityEvent[] {
  return events
    .slice()
    .sort((a, b) => (a.endSec <= 0 ? Number.MAX_SAFE_INTEGER : a.endSec) - (b.endSec <= 0 ? Number.MAX_SAFE_INTEGER : b.endSec) || a.title.localeCompare(b.title))
    .slice(0, limit);
}

export function activityPeriodText(event: ActivityEvent): string {
  const start = event.startSec > 0 ? dayLabel(dayNumber(event.startSec)).slice(5) : "";
  const end = event.endSec > 0 ? dayLabel(dayNumber(event.endSec)).slice(5) : "";
  if (start && end && end !== start) return `${start} ~ ${end}`;
  if (start) return start;
  return event.extParam || "时间待定";
}

export function activityStatus(event: ActivityEvent, nowSec: number): "ongoing" | "upcoming" | "unknown" {
  if (event.startSec <= 0) return "unknown";
  if (nowSec < event.startSec) return "upcoming";
  if (event.endSec <= 0 || nowSec < event.endSec + DAY) return "ongoing";
  return "unknown";
}

// ---------------- 地图隐藏收集品补全与毕业判断（对照 MapLocalDrops.kt） ----------------

interface LocalDropSpec {
  itemId: string;
  mapId: number;
  name: string;
  tokens: readonly string[];
  quality: number;
  createIfMissing?: boolean;
}

const LOCAL_DROP_SPECS: readonly LocalDropSpec[] = [
  { itemId: "local_aijingling_jy", mapId: 19, name: "AI精灵-晶耀", tokens: ["AI精灵", "晶耀"], quality: 4 },
  { itemId: "local_baiyibeibao", mapId: 17, name: "白蚁背包-幻巢", tokens: ["白蚁背包", "幻巢"], quality: 4 },
  { itemId: "local_aijingling", mapId: 13, name: "AI精灵-鎏光", tokens: ["AI精灵", "鎏光"], quality: 4 },
  { itemId: "local_yuanchu_yibian", mapId: 24, name: "原初异变", tokens: ["原初异变"], quality: 4, createIfMissing: true },
];

function normalizeDropName(name: string): string {
  return name.replaceAll("·", "-").replaceAll("•", "-");
}

function matchesTokens(name: string, tokens: readonly string[]): boolean {
  const normalized = normalizeDropName(name);
  return tokens.every(t => normalized.includes(t));
}

export function mergeLocalDrops(
  drops: Record<string, MapDropItem[]>,
  pendants: readonly PendantItem[],
  previous: Record<string, MapDropItem[]> = {},
  pendantsLoaded = true,
): Record<string, MapDropItem[]> {
  const result: Record<string, MapDropItem[]> = { ...drops };
  for (const spec of LOCAL_DROP_SPECS) {
    const key = String(spec.mapId);
    const current = result[key];
    if (!current && !spec.createIfMissing) continue;
    if (current && current.some(item => matchesTokens(item.name, spec.tokens))) continue;

    const pendant = pendants.find(p => matchesTokens(p.name, spec.tokens));
    const cached = previous[key]?.find(item => item.itemId === spec.itemId);

    if (spec.createIfMissing) {
      if (!cached && (!pendantsLoaded || !pendant)) continue;
    } else if (!pendant && !cached && !pendantsLoaded) {
      continue;
    }

    const icon = safeHttpsUrl(pendant?.icon || pendant?.pic || cached?.icon || "");
    const item: MapDropItem = {
      id: 0,
      mapId: spec.mapId,
      itemId: spec.itemId,
      name: spec.name,
      quality: spec.quality,
      icon,
      sort: 0,
      owned: pendant?.owned ?? cached?.owned ?? false,
    };
    result[key] = [item, ...(current ?? [])];
  }
  return result;
}

export function isMapCompleted(drops: Record<string, MapDropItem[]> | undefined, mapId: number): boolean | null {
  if (!drops) return null;
  const list = drops[String(mapId)];
  if (!list || !list.length) return null;
  return list.every(item => item.owned);
}

export function filterUncompletedSections(
  sections: readonly MapSeasonSection[],
  drops: Record<string, MapDropItem[]> | undefined,
): MapSeasonSection[] {
  const out: MapSeasonSection[] = [];
  for (const section of sections) {
    const entries = section.entries.filter(e => isMapCompleted(drops, e.mapId) !== true);
    if (entries.length > 0) out.push({ ...section, entries });
  }
  return out;
}

export function goldenDropStageLabel(item: Pick<GoldenDrop, "dungeonName" | "subModeType">): string {
  const map = item.dungeonName.trim();
  const diff = item.subModeType.trim();
  if (!map) return diff;
  if (!diff) return map;
  return `${map} · ${diff}`;
}

export function makeDemoExtras(nowSec: number): AccountExtras {
  const fmt = (sec: number) => new Date((sec + 8 * 3600) * 1000).toISOString().slice(0, 19).replace("T", " ");
  return {
    syncedAt: nowSec,
    profile: { nickname: "逆行者", avatarUrl: "", seasonLevel: 158 },
    firstWinCount: 3,
    firstWinAt: nowSec,
    activities: [
      {
        title: "大都会×灵笼联动挑战",
        startSec: nowSec - 3 * DAY,
        endSec: nowSec + 5 * DAY,
        description: "活动期间通关大都会×灵笼与灯塔保卫战可累计样本进度，领取联动限定奖励。",
        extParam: "",
      },
      {
        title: "S4 朔望计划赛季冲刺",
        startSec: nowSec - 7 * DAY,
        endSec: nowSec + 12 * DAY,
        description: "完成每周猎场与塔防目标提升赛季等级，解锁传说武器碎片与外观奖励。",
        extParam: "",
      },
      {
        title: "周末双倍首胜掉落",
        startSec: nowSec + 2 * DAY,
        endSec: nowSec + 4 * DAY,
        description: "活动期间每日首胜宝箱刷新次数提升，猎场折磨难度额外加成。",
        extParam: "",
      },
    ],
    collectionsLoaded: true,
    collectionsAt: nowSec,
    collections: {
      "24": [
        { id: 1, mapId: 24, itemId: "local_yuanchu_yibian", name: "原初异变", quality: 4, icon: "", sort: 1, owned: true },
      ],
      "20": [
        { id: 2, mapId: 20, itemId: "demo_20_1", name: "朔望核心", quality: 4, icon: "", sort: 1, owned: true },
        { id: 3, mapId: 20, itemId: "demo_20_2", name: "引渡之翼", quality: 4, icon: "", sort: 2, owned: false },
      ],
      "22": [
        { id: 4, mapId: 22, itemId: "demo_22_1", name: "典狱徽章", quality: 4, icon: "", sort: 1, owned: true },
        { id: 5, mapId: 22, itemId: "demo_22_2", name: "磁电双刃", quality: 4, icon: "", sort: 2, owned: true },
      ],
      "19": [
        { id: 6, mapId: 19, itemId: "local_aijingling_jy", name: "AI精灵-晶耀", quality: 4, icon: "", sort: 1, owned: true },
        { id: 7, mapId: 19, itemId: "demo_19_2", name: "绯樱刃", quality: 4, icon: "", sort: 2, owned: false },
      ],
      "17": [
        { id: 8, mapId: 17, itemId: "local_baiyibeibao", name: "白蚁背包-幻巢", quality: 4, icon: "", sort: 1, owned: true },
        { id: 9, mapId: 17, itemId: "demo_17_2", name: "精绝王冠", quality: 4, icon: "", sort: 2, owned: true },
      ],
    },
    goldenDropsLoaded: true,
    goldenDropsAt: nowSec,
    goldenDropsTotal: 4,
    goldenDrops: [
      {
        goodsId: "demo-1", itemName: "原初异变", quality: 4, iconUrl: "",
        dropTime: fmt(nowSec - 3600 * 6), dropTimestamp: nowSec - 3600 * 6,
        dungeonId: 2004165, dungeonName: "大都会×灵笼", mapId: 24, subModeType: "折磨I", isFirstDrop: true,
      },
      {
        goodsId: "demo-2", itemName: "典狱徽章", quality: 4, iconUrl: "",
        dropTime: fmt(nowSec - DAY - 7200), dropTimestamp: nowSec - DAY - 7200,
        dungeonId: 2004135, dungeonName: "禁魔岛", mapId: 22, subModeType: "炼狱", isFirstDrop: false,
      },
      {
        goodsId: "demo-3", itemName: "白蚁背包-幻巢", quality: 4, iconUrl: "",
        dropTime: fmt(nowSec - 3 * DAY), dropTimestamp: nowSec - 3 * DAY,
        dungeonId: 2004085, dungeonName: "精绝古城", mapId: 17, subModeType: "折磨II", isFirstDrop: true,
      },
      {
        goodsId: "demo-4", itemName: "AI精灵-晶耀", quality: 4, iconUrl: "",
        dropTime: fmt(nowSec - 6 * DAY), dropTimestamp: nowSec - 6 * DAY,
        dungeonId: 2004105, dungeonName: "樱之渊", mapId: 19, subModeType: "超限", isFirstDrop: false,
      },
    ],
  };
}
