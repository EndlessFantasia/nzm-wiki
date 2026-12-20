import { candidates, DAY, modeOfMapId, normalizeMatchMode, type Catalog, type Match } from "./model";
import type { QueryMode, SeasonStats } from "./query";
import type { OfficialStats, WeeklyReport } from "./official";
import { makeDemoExtras, type AccountExtras } from "./extras";

export type Plan = { weapon: string; slots: string[]; obtained: boolean[] };
export type Account = {
  id: string;
  name: string;
  region: string;
  matches: Match[];
  favorites: string[];
  pinned: string[];
  plans: Plan[];
  importedAt?: number;
  official?: OfficialStats;
  weeks?: WeeklyReport[];
  extras?: AccountExtras;
  summary?: { season: number; at: number; stats: SeasonStats | null };
  sync?: { at: number; season: number; owner: string; stop: Partial<Record<QueryMode, string>>; stats: SeasonStats | null };
  cloud?: { enabled?: boolean; revision: number; updatedAt: number | null; dismissedAt?: number };
  vault?: Vault;
};
export type Preferences = {
  accent: "amber" | "mint" | "blue" | "pink" | "violet" | "coral";
  theme: "dark" | "black" | "light" | "system";
  scale: number;
  scoreUnits: Partial<Record<"overview" | "history" | "detail", boolean>>;
  refreshMinutes: number;
  retentionMonths: number;
  mapSeasons: Partial<Record<QueryMode, string[]>>;
  hideCompletedMaps: boolean;
  compactScores: boolean;
  hideMecha: boolean;
  hideAccount: boolean;
  dense: boolean;
};

export const defaults: Preferences = {
  accent: "amber", compactScores: true, hideMecha: false, hideAccount: false, dense: false,
  theme: "dark", scale: 100, scoreUnits: { detail: false }, refreshMinutes: 0, retentionMonths: 0, mapSeasons: {},
  hideCompletedMaps: false,
};

export function account(id: string, name: string, region: string): Account {
  return { id, name, region, matches: [], favorites: [], pinned: [], plans: [] };
}

export function makeDemo(catalog: Catalog, now: number) {
  const demo = account("demo", "逆行者", "演示账号");
  const gun = catalog.weapons.find(w => w.name === "幽冥毒皇");
  const slots = gun ? [1, 2, 3, 4].map(i => candidates(catalog, gun, i)[0]?.id ?? "") : [];
  if (gun) demo.plans = [{ weapon: gun.id, slots, obtained: [true, false, true, false] }];
  const rotation = [24, 24, 19, 14, 311, 17, 21, 1002, 20, 424, 15, 14, 310, 22, 1002, 12];
  const distribution = [6, 4, 7, 2, 5, 8, 4, 6, 3, 7, 4, 5, 3, 4, 7, 6, 3];
  let day = 0, index = 0;
  for (let i = 0; i < 84; i++) {
    const mapId = rotation[i % rotation.length];
    const mode = modeOfMapId(mapId);
    const result = i % 17 === 6 ? "UNFINISHED" : i % 5 === 2 ? "LOSS" : "WIN";
    const eventTimeUnix = now - day * DAY - index * 2310 - (i % 4) * 87 - 120;
    if (++index >= (distribution[day] ?? 5)) {
      day++;
      index = 0;
    }
    const durationSec = 771 + (i * 113) % 930;
    const time = (sec: number) => new Date((sec + 28800) * 1000).toISOString().slice(0, 19).replace("T", " ");
    const bossDamage = 48369241 + (i * 7000017) % 35000000;
    const rivalBossDamage = Math.floor(bossDamage * [0.48, 0.66, 1.35, 0.86][i % 4]);
    const rest = Math.floor(rivalBossDamage * 1.17);
    const coin = 128400 + i * 1301;
    const rank = i % 4 === 2 ? 2 : 1;
    const equipment = gun ? [{
      id: Number(gun.id), quality: 5, name: gun.name,
      plugins: slots.filter(Boolean).map(id => ({ id: Number(id), name: "", quality: 5 })),
    }] : [];
    const areaSec = durationSec - 93;
    demo.matches.push({
      roomId: "example-" + i, eventTimeUnix, eventTime: time(eventTimeUnix), startTime: time(eventTimeUnix - durationSec),
      durationSec, finished: result !== "UNFINISHED", result, mapId, mode, gameMode: 0, modeType: 0,
      subModeType: mode === "HUNT" ? [5, 6, 4, 33][i % 4] : mode === "TOWER" ? [68, 69, 95, 67][i % 4] : 132,
      areaId: "", seasonId: i < 65 ? "4" : "3", score: 3127460 + (i * 314113) % 1900000,
      kills: 326 + (i * 47) % 529, deaths: i % 6, assists: 31 + i % 27, rank,
      detail: mode !== "HUNT" || result === "UNFINISHED" ? null : {
        playerCount: 4, isRogueMatch: i % 4 === 3, coin,
        bossDamage, mobDamage: 79572132 + i * 910237, rivalBossDamage,
        teamBossDamage: bossDamage + rivalBossDamage + rest,
        players: [
          { isSelf: true, rank, bossDamage, coin },
          { isSelf: false, rank: 3 - rank, bossDamage: rivalBossDamage, coin: Math.round(coin * 0.96) },
          { isSelf: false, rank: 3, bossDamage: Math.round(rest * 0.62), coin: Math.round(coin * 0.88) },
          { isSelf: false, rank: 4, bossDamage: rest - Math.round(rest * 0.62), coin: Math.round(coin * 0.82) },
        ].sort((a, b) => a.rank - b.rank).map(p => ({ ...p, battle: {
          score: 3127460 + (i * 314113) % 1900000 + (rank - p.rank) * 200000,
          kills: p.isSelf ? 326 + (i * 47) % 529 : 420 - 55 * p.rank, deaths: i % 6,
          assists: 31 + i % 27, mobDamage: p.isSelf ? 79572132 + i * 910237 : p.bossDamage, loadout: equipment,
        } })),
        loadout: equipment,
        partitions: [
          { id: "1", seconds: Math.floor(areaSec * 0.3) },
          { id: "2", seconds: Math.floor(areaSec * 0.4) },
          { id: "3", seconds: areaSec - Math.floor(areaSec * 0.3) - Math.floor(areaSec * 0.4) },
        ],
        partitionCount: 3, partitionTotalSec: durationSec - 93,
        weaponIds: gun?.id, weaponQualities: gun ? "5" : null,
        pluginIds: slots.filter(Boolean).join("|") || null,
        pluginQualities: slots.filter(Boolean).map(() => "5").join("|") || null,
      },
    });
  }
  demo.extras = makeDemoExtras(now);
  return demo;
}

type Sealed = { iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer };
type LegacyVault = Sealed & { salt: Uint8Array<ArrayBuffer> };
type BrowserVault = Sealed & { key: CryptoKey };
type Vault = BrowserVault | LegacyVault;

export function isLegacyVault(vault?: Vault): vault is LegacyVault {
  return !!vault && "salt" in vault;
}

// IndexedDB 可以直接保存不可导出的 CryptoKey。每次保存都生成新密钥，并将密文绑定到本地账号。
export async function sealCredential(value: string, accountId: string): Promise<BrowserVault> {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new TextEncoder().encode(value);
  try {
    const additionalData = new TextEncoder().encode(accountId);
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData }, key, bytes);
    return { key, iv, ciphertext };
  } finally {
    bytes.fill(0);
  }
}

async function decrypt(vault: Sealed, key: CryptoKey, accountId?: string) {
  const algorithm: AesGcmParams = { name: "AES-GCM", iv: vault.iv };
  if (accountId !== undefined) algorithm.additionalData = new TextEncoder().encode(accountId);
  const data = await crypto.subtle.decrypt(algorithm, key, vault.ciphertext);
  const bytes = new Uint8Array(data);
  try {
    return new TextDecoder().decode(bytes);
  } finally {
    bytes.fill(0);
  }
}

export function readCredential(vault: BrowserVault, accountId: string) {
  return decrypt(vault, vault.key, accountId);
}

// 仅为旧版用户提供一次性迁移。成功写入新凭证之前保留原密文。
export async function readLegacyCredential(vault: LegacyVault, password: string) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: vault.salt, iterations: 600000, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["decrypt"],
  );
  return decrypt(vault, key);
}

// 每个浏览器来源一份库。演示账号只持久化标记和计划，示例战绩永不写入用户档案。
export type Library = { accounts: Account[]; active: string; prefs: Preferences; revision?: number };
export function openLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("nzm-wiki-records", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("profiles");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function normalizeAccountMatches(account: Account): Account {
  let changed = false;
  const matches = account.matches.map(m => {
    const fixed = normalizeMatchMode(m);
    if (fixed !== m) changed = true;
    return fixed;
  });
  return changed ? { ...account, matches } : account;
}

export async function readLibrary(db: IDBDatabase): Promise<Library> {
  const saved = await new Promise<Library | undefined>((resolve, reject) => {
    const request = db.transaction("profiles").objectStore("profiles").get("library");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  if (!saved) return { accounts: [], active: "", prefs: defaults };
  const accounts = saved.accounts.filter(a => a.id !== "demo").map(normalizeAccountMatches);
  const active = accounts.some(a => a.id === saved.active) ? saved.active : accounts[0]?.id ?? "";
  return { ...saved, prefs: { ...defaults, ...saved.prefs }, accounts, active };
}

export class StaleLibraryError extends Error {}

// 另一个标签页删除账号或凭证后，过期快照不能把它写回来。
export function writeLibrary(db: IDBDatabase, library: Library): Promise<Library> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("profiles", "readwrite");
    const store = tx.objectStore("profiles");
    const version = store.get("revision");
    const next = { ...library, revision: (library.revision ?? 0) + 1 };
    const accounts = next.accounts.filter(a => a.id !== "demo");
    const active = accounts.some(a => a.id === next.active) ? next.active : accounts[0]?.id ?? "";
    const persisted = { ...next, accounts, active };
    tx.oncomplete = () => resolve(persisted);
    tx.onabort = () => reject(tx.error);
    version.onsuccess = () => {
      if (version.result !== library.revision) {
        reject(new StaleLibraryError());
        tx.abort();
        return;
      }
      store.put(next.revision, "revision");
      store.put(persisted, "library");
    };
  });
}
