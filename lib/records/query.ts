import { z } from "zod";
import { entry, matchDetail, roomId } from "./model";
import { officialStats, weekEnd, weeklyReport } from "./official";
import {
  activityEventSchema, FIRST_WIN_CHEST_LIMIT, goldenDropSchema, mapDropItemSchema,
  officialProfileSchema,
} from "./extras";

export const localWorkerOrigin = "http://127.0.0.1:8787";
const configuredWorkerOrigin = typeof process !== "undefined"
  ? process.env.NEXT_PUBLIC_RECORDS_WORKER_ORIGIN?.trim()
  : undefined;
const cloudWorkerOrigin = "https://nzm-wiki-api.2923891440.workers.dev";
export const queryPath = "/records/query";
export function localSite(origin: string) {
  return /^http:\/\/(127\.0\.0\.1|localhost):(3000|310[01])$/.test(origin);
}
export function productionSite(origin: string) {
  return origin === "https://nzm-wiki.com" || origin === "https://endlessfantasia.github.io";
}
export const workerOrigin = configuredWorkerOrigin || (
  typeof window !== "undefined" && localSite(window.location.origin) ? localWorkerOrigin : cloudWorkerOrigin
);
const isLocalWorker = workerOrigin === localWorkerOrigin;

export const modeNames = { HUNT: "猎场", TOWER: "塔防", TIME_HUNT: "时空追猎" };
export type QueryMode = keyof typeof modeNames;
export const queryModes = Object.keys(modeNames) as QueryMode[];
const count = z.number().int().nonnegative();
export function avatarUrl(raw: string) {
  try {
    const url = new URL(raw.replace(/^http:/i, "https:"));
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
      !/(^|\.)(qlogo\.cn|gtimg\.cn|qpic\.cn|qq\.com)$/i.test(url.hostname)) return "";
    url.search = "";
    url.hash = "";
    return url.href;
  } catch { return ""; }
}
const roster = z.array(z.object({
  name: z.string().max(96), avatar: z.string().max(1024).transform(avatarUrl),
})).max(64);
export type Roster = z.infer<typeof roster>;
export const seasonStats = z.object({
  hunt: count, tower: count, timeHunt: count, mecha: count, seconds: count,
});
export type SeasonStats = z.infer<typeof seasonStats>;
export const queryRequest = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("stats"), cookie: z.string().max(16384), season: count.min(1).max(999) }),
  z.strictObject({ action: z.literal("weekly"), cookie: z.string().max(16384), date: weekEnd }),
  z.strictObject({ action: z.literal("partner"), cookie: z.string().max(16384), date: weekEnd }),
  z.strictObject({
    action: z.literal("dashboard"), cookie: z.string().max(16384), season: count.min(1).max(999),
    sampleRoomId: roomId.optional(),
  }),
  z.strictObject({ action: z.literal("collections"), cookie: z.string().max(16384), season: count.min(1).max(999) }),
  z.strictObject({ action: z.literal("drops"), cookie: z.string().max(16384), season: count.min(1).max(999) }),
  z.strictObject({
    action: z.literal("sync"), cookie: z.string().max(16384),
    stop: z.partialRecord(z.enum(queryModes), roomId),
  }),
  z.strictObject({
    action: z.literal("detail"), cookie: z.string().max(16384), roomId, season: count.min(1).max(999),
    showRoster: z.literal(true).optional(),
  }),
]);
export type QueryRequest = z.infer<typeof queryRequest>;
export const failures = {
  credential: "Cookie 格式不完整。请使用本人的 QQ 区或微信区小程序登录凭证。",
  expired: "登录状态已失效，请在账号管理中更新 Cookie。",
  rejected: "腾讯接口拒绝了请求，请检查凭证来源和有效期，或稍后重试。",
  limited: "请求过于频繁，请稍后重试。",
  unavailable: "腾讯暂未提供这局的个人详情。",
  format: "战绩接口返回的数据格式异常，未修改本地战绩。",
  upstream: isLocalWorker
    ? "本机 Worker 无法连接腾讯战绩接口，请稍后重试。"
    : "战绩同步服务暂时无法连接腾讯接口，请稍后重试。",
  timeout: "查询超时，已保留本地战绩。请稍后重试。",
  invalid: "本地请求无效，请刷新页面后重试。",
  offline: isLocalWorker
    ? "无法连接本机 Worker，请确认 wrangler dev 正在 127.0.0.1:8787 运行。"
    : "无法连接战绩同步服务，请检查网络或稍后重试。",
  vault: "无法读取本地加密凭证，请在账号管理中重新保存 Cookie。",
  region: "凭证和账号区服不一致，请检查当前账号的区服。",
  owner: "凭证与此前同步的账号不一致，请切换或新建本地账号。",
  cloud: "云端战绩暂时不可用，已保留本地数据。",
  cloudDisabled: "云端同步已由账号设置关闭，已保留本地数据。",
  cloudConflict: "云端存在较新版本，已自动合并后重试。",
};
export class QueryError extends Error {
  constructor(readonly code: keyof typeof failures) { super(failures[code]); }
}

const prefetch = z.object({
  missing: z.array(roomId).max(5),
  error: z.enum(Object.keys(failures) as (keyof typeof failures)[]).optional(),
});
export type Prefetch = z.infer<typeof prefetch>;
export const queryResult = z.discriminatedUnion("action", [
  z.object({ action: z.literal("stats"), stats: officialStats }),
  z.object({ action: z.literal("weekly"), report: weeklyReport }),
  z.object({ action: z.literal("partner"), date: weekEnd, roster: roster.length(1) }),
  z.object({
    action: z.literal("dashboard"),
    profile: officialProfileSchema.nullable(),
    firstWinCount: count.max(FIRST_WIN_CHEST_LIMIT).nullable(),
    activities: z.array(activityEventSchema).max(100),
  }),
  z.object({
    action: z.literal("collections"),
    drops: z.record(z.string(), z.array(mapDropItemSchema).max(64)),
    pendantsLoaded: z.boolean(),
  }),
  z.object({
    action: z.literal("drops"),
    total: count,
    items: z.array(goldenDropSchema).max(500),
  }),
  z.object({
    action: z.literal("sync"), season: count, stats: seasonStats.nullable(),
    matches: z.array(entry).max(300), prefetch: prefetch.optional(),
  }),
  z.object({ action: z.literal("detail"), roomId, detail: matchDetail, roster: roster.optional() }),
]);

// 只接受单行小程序 Cookie。保留实际 appid 和会话字段，不补造或替换身份信息。
export function parseCredential(raw: string) {
  const cookie = raw.trim().replace(/^cookie:\s*/i, "");
  if (!cookie || cookie.length > 16384 || /[^\x20-\x7e]/.test(cookie)) throw new QueryError("credential");
  const fields = new Map<string, string>();
  for (const pair of cookie.split(";")) {
    if (!pair.trim()) continue;
    const index = pair.indexOf("=");
    const key = pair.slice(0, index).trim().toLowerCase();
    if (index <= 0 || !/^[\w.-]+$/.test(key) || fields.has(key)) throw new QueryError("credential");
    fields.set(key, pair.slice(index + 1).trim());
  }
  const openid = fields.get("openid");
  const type = fields.get("acctype");
  const wx = type === "mini" || (!type && fields.get("appid")?.startsWith("wx"));
  if (!openid || (wx
    ? !["ieg_ams_session_token", "ieg_ams_token", "ieg_ams_token_v2"].some(k => fields.get(k))
    : type !== "qc" || !fields.get("appid") || !fields.get("access_token"))) {
    throw new QueryError("credential");
  }
  return { cookie, openid, region: wx ? "微信区" : "QQ 区" };
}

export interface HarCookieScanResult {
  looksLikeHar: boolean;
  entryCount: number;
  cookie: string | null;
}

// 本地浏览器内从抓包 HAR 提取小程序 Cookie（对照 antigravitypanel-android HarCredentialScanner.kt）
export function scanMiniProgramCookieFromHar(text: string): HarCookieScanResult {
  if (!text.trim()) return { looksLikeHar: false, entryCount: 0, cookie: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { looksLikeHar: false, entryCount: 0, cookie: null };
  }
  const entries = (parsed as { log?: { entries?: unknown } })?.log?.entries;
  if (!Array.isArray(entries)) return { looksLikeHar: false, entryCount: 0, cookie: null };

  for (const item of entries) {
    const req = (item as {
      request?: {
        url?: unknown;
        headers?: Array<{ name?: unknown; value?: unknown }>;
        cookies?: Array<{ name?: unknown; value?: unknown }>;
      };
    })?.request;
    if (!req) continue;

    const candidates: string[] = [];
    if (Array.isArray(req.headers)) {
      for (const h of req.headers) {
        if (typeof h?.name === "string" && h.name.trim().toLowerCase() === "cookie" && typeof h.value === "string" && h.value.trim()) {
          candidates.push(h.value.trim());
        }
      }
    }
    if (Array.isArray(req.cookies)) {
      const pairs = req.cookies
        .filter(c => typeof c?.name === "string" && c.name.trim() && typeof c.value === "string")
        .map(c => `${(c.name as string).trim()}=${c.value as string}`);
      if (pairs.length) candidates.push(pairs.join("; "));
    }
    if (typeof req.url === "string" && req.url.includes("?")) {
      const query = req.url.slice(req.url.indexOf("?") + 1).split("#")[0];
      if (query) candidates.push(query.split("&").filter(Boolean).join("; "));
    }

    for (const candidate of candidates) {
      try {
        const result = parseCredential(candidate);
        return { looksLikeHar: true, entryCount: entries.length, cookie: result.cookie };
      } catch {
        // 非目标请求继续扫描下一候选
      }
    }
  }

  return { looksLikeHar: true, entryCount: entries.length, cookie: null };
}
