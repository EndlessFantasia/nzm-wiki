import { candidates, DAY, type Catalog, type Match } from "./model";
import type { QueryMode, SeasonStats } from "./query";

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
  sync?: { at: number; season: number; owner: string; stop: Partial<Record<QueryMode, string>>; stats: SeasonStats | null };
  vault?: Vault;
};
export type Preferences = {
  accent: "amber" | "mint" | "blue" | "pink";
  compactScores: boolean;
  hideMecha: boolean;
  hideAccount: boolean;
  dense: boolean;
};

export const defaults: Preferences = {
  accent: "amber", compactScores: true, hideMecha: false, hideAccount: false, dense: false,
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
    const mode = mapId >= 1000 ? "MECHA" : mapId === 424 ? "TIME_HUNT" : mapId >= 300 ? "TOWER" : "HUNT";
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
    demo.matches.push({
      roomId: "example-" + i, eventTimeUnix, eventTime: time(eventTimeUnix), startTime: time(eventTimeUnix - durationSec),
      durationSec, finished: result !== "UNFINISHED", result, mapId, mode, gameMode: 0, modeType: 0,
      subModeType: mode === "HUNT" ? [5, 6, 4, 33][i % 4] : mode === "TOWER" ? [68, 69, 95, 67][i % 4] : 132,
      areaId: "", seasonId: i < 65 ? "4" : "3", score: 3127460 + (i * 314113) % 1900000,
      kills: 326 + (i * 47) % 529, deaths: i % 6, assists: 31 + i % 27, rank: i % 4 === 2 ? 2 : 1,
      detail: mode !== "HUNT" || result === "UNFINISHED" ? null : {
        playerCount: 4, isRogueMatch: i % 4 === 3, coin: 128400 + i * 1301,
        bossDamage, mobDamage: 79572132 + i * 910237, rivalBossDamage,
        teamBossDamage: bossDamage + rivalBossDamage + Math.floor(rivalBossDamage * 1.17),
        partitionCount: 3, partitionTotalSec: durationSec - 93,
        weaponIds: gun?.id, weaponQualities: gun ? "5" : null,
        pluginIds: slots.filter(Boolean).join("|") || null,
        pluginQualities: slots.filter(Boolean).map(() => "5").join("|") || null,
      },
    });
  }
  return demo;
}

// 解锁密码不落盘。凭证只在用户主动查询时短暂解密，不进入地址、站点 Cookie 或导出文件。
type Vault = { salt: Uint8Array<ArrayBuffer>; iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer };

async function vaultKey(password: string, salt: Vault["salt"]) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}

export async function sealCredential(value: string, password: string): Promise<Vault> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await vaultKey(password, salt);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(value));
  return { salt, iv, ciphertext };
}

export async function unlockCredential(vault: Vault, password: string) {
  const key = await vaultKey(password, vault.salt);
  const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: vault.iv }, key, vault.ciphertext);
  return new Uint8Array(data);
}

export async function checkPassword(vault: Vault, password: string) {
  (await unlockCredential(vault, password)).fill(0);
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

export async function readLibrary(db: IDBDatabase, demo: Account): Promise<Library> {
  const saved = await new Promise<Library | undefined>((resolve, reject) => {
    const request = db.transaction("profiles").objectStore("profiles").get("library");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  if (!saved) return { accounts: [demo], active: demo.id, prefs: defaults };
  return { ...saved, prefs: { ...defaults, ...saved.prefs }, accounts: saved.accounts.map(a =>
    a.id === demo.id ? { ...demo, favorites: a.favorites, pinned: a.pinned, plans: a.plans } : a) };
}

export class StaleLibraryError extends Error {}

// 另一个标签页删除账号或凭证后，过期快照不能把它写回来。
export function writeLibrary(db: IDBDatabase, library: Library): Promise<Library> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("profiles", "readwrite");
    const store = tx.objectStore("profiles");
    const version = store.get("revision");
    const next = { ...library, revision: (library.revision ?? 0) + 1 };
    tx.oncomplete = () => resolve(next);
    tx.onabort = () => reject(tx.error);
    version.onsuccess = () => {
      if (version.result !== library.revision) {
        reject(new StaleLibraryError());
        tx.abort();
        return;
      }
      store.put(next.revision, "revision");
      store.put({
        ...next, accounts: next.accounts.map(a => a.id === "demo" ? { ...a, matches: [] } : a),
      }, "library");
    };
  });
}
