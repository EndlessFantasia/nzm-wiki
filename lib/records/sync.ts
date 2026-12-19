import { isLegacyVault, readCredential, type Account } from "./local";
import { mergeMatches, normalizeMatchMode, type Match } from "./model";
import {
  failures, localSite, parseCredential, queryModes, queryPath, queryResult, workerOrigin,
  QueryError, type QueryRequest,
} from "./query";

export function canQuery() {
  return process.env.NODE_ENV === "development" && typeof window !== "undefined" && localSite(window.location.origin);
}

// 绑定只在浏览器内使用，既不存储 openid 原文，也不把它放进战绩导出。
export async function sessionFor(account: Account, raw: string) {
  const { cookie, openid, region } = parseCredential(raw);
  if (account.region !== "其他区服" && region !== account.region) throw new QueryError("region");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode([account.id, region, openid].join(":")));
  const owner = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  if (account.sync && account.sync.owner !== owner) throw new QueryError("owner");
  return { cookie, owner, region };
}

async function requestWorker(payload: QueryRequest, cancel: AbortSignal) {
  const timeout = AbortSignal.timeout(60000);
  const response = await fetch(workerOrigin + queryPath, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
    signal: AbortSignal.any([cancel, timeout]),
  }).catch(() => {
    throw new QueryError(timeout.aborted ? "timeout" : "offline");
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const code = data?.error;
    throw new QueryError(typeof code === "string" && Object.hasOwn(failures, code) ? code as keyof typeof failures : "offline");
  }
  const result = queryResult.safeParse(data);
  if (!result.success || result.data.action !== payload.action) throw new QueryError("format");
  return result.data;
}

export async function queryAccount(account: Account, cancel: AbortSignal, match?: Match) {
  if (!canQuery() || account.id === "demo" || !account.vault) throw new QueryError("invalid");
  if (isLegacyVault(account.vault)) throw new QueryError("vault");
  if (match && !account.sync) throw new QueryError("invalid");
  cancel.throwIfAborted();
  const raw = await readCredential(account.vault, account.id).catch(() => { throw new QueryError("vault"); });
  const { cookie, owner, region } = await sessionFor(account, raw);
  cancel.throwIfAborted();
  // 只使用上次在线查询得到的截止房间，避免手工导入的一局阻断补全。
  const stop = { ...account.sync?.stop };
  const result = await requestWorker(match
    ? { action: "detail", cookie, roomId: match.roomId, season: Number(match.seasonId) || account.sync?.season || 4 }
    : { action: "sync", cookie, stop }, cancel);
  cancel.throwIfAborted();
  if (result.action === "detail") {
    if (!match || match.roomId !== result.roomId || !account.sync) throw new QueryError("format");
    return { matches: mergeMatches(account.matches, [{ ...match, detail: result.detail }]) };
  }
  const incoming = result.matches.map(normalizeMatchMode);
  const matches = mergeMatches(account.matches, incoming);
  for (const mode of queryModes) {
    const latest = incoming.find(m => m.mode === mode && m.finished);
    if (latest) stop[mode] = latest.roomId;
  }
  const sync = {
    owner, stop, season: result.season, stats: result.stats, at: Math.floor(Date.now() / 1000),
  };
  return { matches, sync, region };
}
