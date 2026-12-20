import { isLegacyVault, readCredential, type Account } from "./local";
import { mergeMatches, normalizeMatchMode, roomId, type Match, type MatchDetail } from "./model";
import { mergeLocalDrops, upcomingActivities, type AccountExtras } from "./extras";
import {
  browserDeviceId, cloudPullResponse, cloudPushResponse, cloudSettingsPath, cloudSettingsResponse,
  cloudSnapshotOf, cloudStatusPath, cloudStatusResponse, mergeCloudAccount,
  type CloudMeta, type CloudSettingsResponse,
} from "./cloud-sync";
import {
  failures, localSite, parseCredential, productionSite, queryModes, queryPath, queryResult, workerOrigin,
  QueryError, type QueryRequest,
} from "./query";

export function canQuery() {
  return typeof window !== "undefined" && (localSite(window.location.origin) || productionSite(window.location.origin));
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

const cloudPullPath = "/records/sync/pull";
const cloudPushPath = "/records/sync/push";

async function requestCloud<T>(
  path: string,
  payload: unknown,
  schema: { safeParse(value: unknown): { success: boolean; data?: T } },
  cancel: AbortSignal,
) {
  const timeout = AbortSignal.timeout(60000);
  const response = await fetch(workerOrigin + path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
    signal: AbortSignal.any([cancel, timeout]),
  }).catch(() => {
    cancel.throwIfAborted();
    throw new QueryError(timeout.aborted ? "timeout" : "cloud");
  });
  cancel.throwIfAborted();
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const code = (data as { error?: unknown } | null)?.error;
    if (code === "conflict") throw new QueryError("cloudConflict");
    if (code === "sync_disabled") throw new QueryError("cloudDisabled");
    if (code === "invalid") throw new QueryError("format");
    throw new QueryError("cloud");
  }
  const result = schema.safeParse(data);
  if (!result.success || result.data === undefined) throw new QueryError("format");
  return result.data;
}

async function openSession(account: Account, cancel: AbortSignal) {
  if (!canQuery() || account.id === "demo" || !account.vault) throw new QueryError("invalid");
  if (isLegacyVault(account.vault)) throw new QueryError("vault");
  cancel.throwIfAborted();
  const raw = await readCredential(account.vault, account.id).catch(() => { throw new QueryError("vault"); });
  const session = await sessionFor(account, raw);
  cancel.throwIfAborted();
  return session;
}

export async function pullCloudAccount(account: Account, cancel: AbortSignal) {
  const { cookie } = await openSession(account, cancel);
  try {
    const remote = await requestCloud(cloudPullPath, { cookie }, cloudPullResponse, cancel);
    const localRevision = account.cloud?.revision ?? 0;
    const meta: CloudMeta = { revision: remote.revision, updatedAt: remote.updatedAt };
    if (remote.payload && (!account.cloud || remote.revision > localRevision)) {
      return { account: mergeCloudAccount(account, remote.payload, meta), changed: true, error: null };
    }
    if (remote.revision > localRevision) return { account: { ...account, cloud: meta }, changed: true, error: null };
    return { account, changed: false, error: null };
  } catch (error) {
    cancel.throwIfAborted();
    return {
      account,
      changed: false,
      error: error instanceof QueryError ? error : new QueryError("cloud"),
    };
  }
}

export async function checkCloudDevices(account: Account, cancel: AbortSignal) {
  const { cookie } = await openSession(account, cancel);
  try {
    return {
      ...(await requestCloud(
        cloudStatusPath, { cookie, deviceId: browserDeviceId() }, cloudStatusResponse, cancel,
      )),
      error: null,
    };
  } catch (error) {
    cancel.throwIfAborted();
    return {
      action: "status" as const,
      syncEnabled: false,
      deviceCount: 1,
      revision: account.cloud?.revision ?? 0,
      updatedAt: account.cloud?.updatedAt ?? null,
      hasCloudData: false,
      error: error instanceof QueryError ? error : new QueryError("cloud"),
    };
  }
}

export async function setCloudSyncSetting(account: Account, enabled: boolean, cancel: AbortSignal): Promise<{
  account: Account;
  status: CloudSettingsResponse;
}> {
  const { cookie } = await openSession(account, cancel);
  const status = await requestCloud(
    cloudSettingsPath, { cookie, enabled }, cloudSettingsResponse, cancel,
  );
  return {
    account: {
      ...account,
      cloud: { revision: status.revision, updatedAt: status.updatedAt, ...(account.cloud?.dismissedAt ? { dismissedAt: account.cloud.dismissedAt } : {}) },
    },
    status,
  };
}

export async function pushCloudAccount(account: Account, cancel: AbortSignal) {
  const { cookie } = await openSession(account, cancel);
  let payload;
  try {
    payload = cloudSnapshotOf(account);
  } catch {
    throw new QueryError("cloud");
  }
  const baseRevision = account.cloud?.revision ?? 0;
  const push = async (base: Account, snapshot: typeof payload, revision: number) => {
    const remote = await requestCloud(
      cloudPushPath, { cookie, baseRevision: revision, payload: snapshot }, cloudPushResponse, cancel,
    );
    return {
      ...base,
      cloud: { ...base.cloud, revision: remote.revision, updatedAt: remote.updatedAt },
    };
  };
  try {
    return { account: await push(account, payload, baseRevision), recovered: false };
  } catch (error) {
    if (!(error instanceof QueryError) || error.code !== "cloudConflict") throw error;
    const latest = await requestCloud(cloudPullPath, { cookie }, cloudPullResponse, cancel);
    if (!latest.payload) throw error;
    const merged = mergeCloudAccount(account, latest.payload, {
      revision: latest.revision, updatedAt: latest.updatedAt,
    });
    let mergedPayload;
    try {
      mergedPayload = cloudSnapshotOf(merged);
    } catch {
      throw new QueryError("cloud");
    }
    return {
      account: await push(merged, mergedPayload, latest.revision),
      recovered: true,
    };
  }
}

export async function queryAccount(account: Account, cancel: AbortSignal) {
  const { cookie, owner, region } = await openSession(account, cancel);
  // 只使用上次在线查询得到的截止房间，避免手工导入的一局阻断补全。
  const stop = { ...account.sync?.stop };
  const result = await requestWorker({ action: "sync", cookie, stop }, cancel);
  cancel.throwIfAborted();
  if (result.action !== "sync") throw new QueryError("format");
  const incoming = result.matches.map(normalizeMatchMode);
  const matches = mergeMatches(account.matches, incoming);
  for (const mode of queryModes) {
    const latest = incoming.find(m => m.mode === mode && m.finished);
    if (latest) stop[mode] = latest.roomId;
  }
  const sync = {
    owner, stop, season: result.season, stats: result.stats ?? (account.sync?.season === result.season ? account.sync.stats : null),
    at: Math.floor(Date.now() / 1000),
  };
  return { matches, sync, region, prefetch: result.prefetch };
}

export function needsTeamDetail(m: Match) {
  return m.finished && m.mode === "HUNT" && (!m.detail?.players || !m.detail.partitions ||
    m.detail.players.some(p => !p.battle));
}

export async function queryOfficial(account: Account, cancel: AbortSignal, date?: string) {
  if (!account.sync) throw new QueryError("invalid");
  const { cookie } = await openSession(account, cancel);
  const result = await requestWorker(date
    ? { action: "weekly", cookie, date }
    : { action: "stats", cookie, season: account.sync.season }, cancel);
  cancel.throwIfAborted();
  if (result.action === "weekly" && result.report.date === date) return result;
  if (result.action === "stats" && !date) return result;
  throw new QueryError("format");
}

function pickSampleRoomId(account: Account): string | undefined {
  const stopHunt = account.sync?.stop.HUNT;
  if (stopHunt && roomId.safeParse(stopHunt).success) return stopHunt;
  const recent = account.matches.find(m => m.mode === "HUNT" && m.finished && roomId.safeParse(m.roomId).success);
  return recent?.roomId;
}

export async function queryDashboard(account: Account, cancel: AbortSignal): Promise<Partial<AccountExtras>> {
  if (!account.sync) throw new QueryError("invalid");
  const { cookie } = await openSession(account, cancel);
  const sampleRoomId = pickSampleRoomId(account);
  const result = await requestWorker(
    { action: "dashboard", cookie, season: account.sync.season, ...(sampleRoomId ? { sampleRoomId } : {}) },
    cancel,
  );
  cancel.throwIfAborted();
  if (result.action !== "dashboard") throw new QueryError("format");
  const now = Math.floor(Date.now() / 1000);
  const prev = account.extras;
  const activePrev = prev?.activities ? upcomingActivities(prev.activities, now) : [];
  return {
    syncedAt: now,
    profile: result.profile
      ? {
          nickname: result.profile.nickname || prev?.profile?.nickname || "",
          avatarUrl: result.profile.avatarUrl || prev?.profile?.avatarUrl || "",
          seasonLevel: result.profile.seasonLevel || prev?.profile?.seasonLevel || 0,
        }
      : prev?.profile,
    firstWinCount: result.firstWinCount !== null ? result.firstWinCount : prev?.firstWinCount ?? null,
    firstWinAt: result.firstWinCount !== null ? now : prev?.firstWinAt,
    activities: result.activities.length ? result.activities : activePrev,
  };
}

export async function queryCollections(account: Account, cancel: AbortSignal): Promise<Partial<AccountExtras>> {
  if (!account.sync) throw new QueryError("invalid");
  const { cookie } = await openSession(account, cancel);
  const result = await requestWorker({ action: "collections", cookie, season: account.sync.season }, cancel);
  cancel.throwIfAborted();
  if (result.action !== "collections") throw new QueryError("format");
  const prev = account.extras?.collections ?? {};
  const collections = result.pendantsLoaded
    ? result.drops
    : mergeLocalDrops(result.drops, [], prev, false);
  return {
    collections,
    collectionsLoaded: true,
    collectionsAt: Math.floor(Date.now() / 1000),
  };
}

export async function queryGoldenDrops(account: Account, cancel: AbortSignal): Promise<Partial<AccountExtras>> {
  if (!account.sync) throw new QueryError("invalid");
  const { cookie } = await openSession(account, cancel);
  const result = await requestWorker({ action: "drops", cookie, season: account.sync.season }, cancel);
  cancel.throwIfAborted();
  if (result.action !== "drops") throw new QueryError("format");
  return {
    goldenDrops: result.items,
    goldenDropsTotal: result.total,
    goldenDropsLoaded: true,
    goldenDropsAt: Math.floor(Date.now() / 1000),
  };
}

export const BACKFILL_BATCH = 6;

// 仅用户点开时读取，名单不进入 Match、IndexedDB 和导出文件。
export async function queryPartner(account: Account, date: string, signal: AbortSignal) {
  if (!account.sync) throw new QueryError("invalid");
  const { cookie } = await openSession(account, signal);
  const result = await requestWorker({ action: "partner", cookie, date }, signal);
  signal.throwIfAborted();
  if (result.action !== "partner" || result.date !== date) throw new QueryError("format");
  return result.roster;
}

export async function queryRoster(account: Account, match: Match, signal: AbortSignal) {
  if (!account.sync || !match.detail?.players) throw new QueryError("invalid");
  const { cookie } = await openSession(account, signal);
  const result = await requestWorker({
    action: "detail", cookie, roomId: match.roomId, showRoster: true,
    season: Number(match.seasonId) || account.sync.season,
  }, signal);
  signal.throwIfAborted();
  const players = match.detail.players;
  if (result.action !== "detail" || result.roomId !== match.roomId || result.roster?.length !== players.length ||
      !players.every((p, i) => {
        const current = result.detail.players?.[i];
        return p.rank === current?.rank && p.isSelf === current.isSelf && p.bossDamage === current.bossDamage;
      })) throw new QueryError("unavailable");
  return result.roster;
}

// 一轮只解密一次，逐局请求。单局没有详情时继续，登录失效、限流等错误则保留本轮已取得的结果。
export async function queryDetails(account: Account, rows: Match[], cancel: AbortSignal) {
  if (!account.sync || !rows.length || rows.length > BACKFILL_BATCH) throw new QueryError("invalid");
  const { cookie } = await openSession(account, cancel);
  const updates = new Map<string, MatchDetail>();
  const missing: string[] = [];
  let error = "";
  for (const match of rows) {
    cancel.throwIfAborted();
    const seasonId = Number(match.seasonId);
    const season = Number.isInteger(seasonId) && seasonId > 0 && seasonId <= 999 ? seasonId : account.sync.season;
    try {
      const result = await requestWorker({ action: "detail", cookie, roomId: match.roomId, season }, cancel);
      cancel.throwIfAborted();
      if (result.action !== "detail" || result.roomId !== match.roomId) throw new QueryError("format");
      if (!match.detail || result.detail.players) updates.set(match.roomId, result.detail);
      if (needsTeamDetail({ ...match, detail: result.detail })) missing.push(match.roomId);
    } catch (err) {
      cancel.throwIfAborted();
      if (err instanceof QueryError && err.code === "unavailable") {
        missing.push(match.roomId);
        continue;
      }
      error = err instanceof QueryError ? err.message : "查询失败，请稍后重试。";
      break;
    }
  }
  return { updates, missing, error };
}
