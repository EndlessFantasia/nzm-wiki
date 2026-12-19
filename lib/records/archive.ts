import { z } from "zod";
import { account, type Account, type Library } from "./local";
import { entry, mergeMatches, roomId, DAY } from "./model";
import { officialStats, weeklyReport } from "./official";
import { seasonStats } from "./query";
import { activityEventSchema, goldenDropSchema, mapDropItemSchema, officialProfileSchema } from "./extras";

const number = z.number().int().nonnegative();
const plan = z.object({
  weapon: z.string().max(128), slots: z.array(z.string().max(128)).length(4),
  obtained: z.array(z.boolean()).length(4),
});
const seasonKeys = z.array(z.string().regex(/^S\d+$/)).max(100);
const extras = z.object({
  syncedAt: number.optional(),
  profile: officialProfileSchema.optional(),
  firstWinCount: number.nullable().optional(), firstWinAt: number.optional(),
  activities: z.array(activityEventSchema).max(256).optional(),
  collections: z.record(z.string().regex(/^\d+$/), z.array(mapDropItemSchema).max(64)).optional(),
  collectionsLoaded: z.boolean().optional(), collectionsAt: number.optional(),
  goldenDrops: z.array(goldenDropSchema).max(512).optional(), goldenDropsTotal: number.optional(),
  goldenDropsLoaded: z.boolean().optional(), goldenDropsAt: number.optional(),
});
const preferences = z.object({
  accent: z.enum(["amber", "mint", "blue", "pink", "violet", "coral"]),
  compactScores: z.boolean(), hideMecha: z.boolean(), hideAccount: z.boolean(), dense: z.boolean(),
  theme: z.enum(["dark", "black", "light", "system"]), scale: number.min(80).max(125),
  scoreUnits: z.object({ overview: z.boolean().optional(), history: z.boolean().optional(), detail: z.boolean().optional() }),
  refreshMinutes: z.literal([0, 5, 10, 15, 30, 60]), retentionMonths: z.literal([0, 3, 6, 9]),
  mapSeasons: z.object({ HUNT: seasonKeys.optional(), TOWER: seasonKeys.optional(), TIME_HUNT: seasonKeys.optional() }),
  hideCompletedMaps: z.boolean().default(false),
});
const profile = z.object({
  name: z.string().trim().min(1).max(64), region: z.enum(["QQ 区", "微信区", "其他区服"]),
  matches: z.array(entry), pinned: z.array(roomId), favorites: z.array(roomId), plans: z.array(plan),
  importedAt: number.optional(), official: officialStats.optional(), weeks: z.array(weeklyReport).optional(),
  extras: extras.optional(),
  summary: z.object({ season: number, at: number, stats: seasonStats.nullable() }).optional(),
});
const archive = z.object({
  format: z.literal("nzm-wiki.records"), version: z.literal(1), at: number,
  accounts: z.array(profile).min(1), active: number, prefs: preferences,
});
export type Archive = z.infer<typeof archive>;

// 白名单同时用于读写，凭证、加密密钥、绑定摘要和同步游标都不会跨浏览器迁移。
export function createArchive(library: Library): Archive {
  const profiles = library.accounts.filter(a => a.id !== "demo");
  return archive.parse({
    format: "nzm-wiki.records", version: 1, at: Math.floor(Date.now() / 1000),
    active: Math.max(0, profiles.findIndex(a => a.id === library.active)), prefs: library.prefs,
    accounts: profiles.map(a => ({ ...a, summary: a.sync ?? a.summary })),
  });
}

export function parseArchive(text: string): Archive {
  return archive.parse(JSON.parse(text));
}

export function restoreArchive(library: Library, data: Archive, restorePrefs: boolean): Library {
  const accounts = data.accounts.map(raw => ({
    ...account(crypto.randomUUID(), raw.name, raw.region), ...raw, matches: mergeMatches([], raw.matches),
  }));
  // 还原为独立档案。旧账号的凭证和标记不参与合并，清理期限也不自动套用到其他账号。
  return {
    ...library, active: (accounts[data.active] ?? accounts[0]).id,
    accounts: [...library.accounts, ...accounts],
    prefs: restorePrefs ? { ...data.prefs, retentionMonths: library.prefs.retentionMonths } : library.prefs,
  };
}

// 按北京时间减去完整的日历月，月末截到目标月份的最后一天。未知时间与手动标记的对局保留。
export function retainMatches(source: Account, months: number, now: number) {
  if (!months) return source.matches;
  const date = new Date((now + 28800) * 1000);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() - months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  const cutoff = date.getTime() / 1000 - 28800 + (Math.min(day, last) - 1) * DAY;
  const marked = new Set([...source.pinned, ...source.favorites]);
  return source.matches.filter(m => !m.eventTimeUnix || m.eventTimeUnix >= cutoff || marked.has(m.roomId));
}
