import { z } from "zod";
import { entry, mergeMatches, roomId, type Match } from "./model";
import { mergeOfficialStats, officialStats, weeklyReport, type OfficialStats, type WeeklyReport } from "./official";
import {
  activityEventSchema, goldenDropSchema, mapDropItemSchema, officialProfileSchema,
  type AccountExtras,
} from "./extras";
import type { Account, Plan } from "./local";

const nonNegative = z.number().int().nonnegative();
const textId = z.string().max(256);

const plan = z.object({
  weapon: textId,
  slots: z.array(textId).max(16),
  obtained: z.array(z.boolean()).max(16),
});

const extras = z.object({
  syncedAt: nonNegative.optional(),
  profile: officialProfileSchema.optional(),
  firstWinCount: nonNegative.max(7).nullable().optional(),
  firstWinAt: nonNegative.optional(),
  activities: z.array(activityEventSchema).max(100).optional(),
  collections: z.record(z.string().max(64), z.array(mapDropItemSchema).max(64)).optional(),
  collectionsLoaded: z.boolean().optional(),
  collectionsAt: nonNegative.optional(),
  goldenDrops: z.array(goldenDropSchema).max(500).optional(),
  goldenDropsTotal: nonNegative.optional(),
  goldenDropsLoaded: z.boolean().optional(),
  goldenDropsAt: nonNegative.optional(),
});

export const cloudSyncSnapshot = z.object({
  schemaVersion: z.literal(1),
  matches: z.array(entry).max(50000),
  favorites: z.array(textId).max(10000),
  pinned: z.array(roomId).max(10000),
  plans: z.array(plan).max(1000),
  official: officialStats.nullable().optional(),
  weeks: z.array(weeklyReport).max(104).optional(),
  extras: extras.optional(),
});
export type CloudSyncSnapshot = z.infer<typeof cloudSyncSnapshot>;

export const cloudPullResponse = z.object({
  action: z.literal("pull"),
  payload: cloudSyncSnapshot.nullable(),
  revision: nonNegative,
  updatedAt: nonNegative.nullable(),
});
export type CloudPullResponse = z.infer<typeof cloudPullResponse>;

export const cloudPushResponse = z.object({
  action: z.literal("push"),
  revision: nonNegative,
  updatedAt: nonNegative,
});
export type CloudPushResponse = z.infer<typeof cloudPushResponse>;

export const cloudStatusResponse = z.object({
  action: z.literal("status"),
  syncEnabled: z.boolean(),
  deviceCount: nonNegative.max(100),
  revision: nonNegative,
  updatedAt: nonNegative.nullable(),
  hasCloudData: z.boolean(),
});
export type CloudStatusResponse = z.infer<typeof cloudStatusResponse>;

export const cloudStatusPath = "/records/sync/status";
export const cloudSettingsPath = "/records/sync/settings";
export const cloudSettingsResponse = z.object({
  action: z.literal("settings"),
  syncEnabled: z.boolean(),
  revision: nonNegative,
  updatedAt: nonNegative.nullable(),
  hasCloudData: z.boolean(),
});
export type CloudSettingsResponse = z.infer<typeof cloudSettingsResponse>;

export type CloudMeta = { revision: number; updatedAt: number | null };

let temporaryDeviceId = "";
export function browserDeviceId() {
  if (typeof window === "undefined") return "";
  const key = "nzm-wiki:cloud-device-id";
  try {
    const saved = window.localStorage.getItem(key);
    if (saved && /^[A-Za-z0-9_-]{16,128}$/.test(saved)) return saved;
    const created = crypto.randomUUID();
    window.localStorage.setItem(key, created);
    return created;
  } catch {
    if (!temporaryDeviceId) temporaryDeviceId = crypto.randomUUID();
    return temporaryDeviceId;
  }
}

export function cloudSnapshotOf(account: Account): CloudSyncSnapshot {
  return cloudSyncSnapshot.parse({
    schemaVersion: 1,
    matches: account.matches,
    favorites: account.favorites,
    pinned: account.pinned,
    plans: account.plans,
    ...(account.official ? { official: account.official } : {}),
    ...(account.weeks ? { weeks: account.weeks } : {}),
    ...(account.extras ? { extras: account.extras } : {}),
  });
}

function unique(values: string[]) {
  return [...new Set(values)];
}

function mergePlans(local: Plan[], remote: Plan[]): Plan[] {
  const byWeapon = new Map(local.map(item => [item.weapon, item]));
  for (const item of remote) byWeapon.set(item.weapon, item);
  return [...byWeapon.values()];
}

function mergeWeeks(local: WeeklyReport[] | undefined, remote: WeeklyReport[] | undefined) {
  if (!local && !remote) return undefined;
  const byDate = new Map((local ?? []).map(item => [item.date, item]));
  for (const item of remote ?? []) byDate.set(item.date, item);
  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export function cloudAccountPatch(account: Account): Pick<
  Account, "matches" | "favorites" | "pinned" | "plans" | "official" | "weeks" | "extras" | "cloud"
> {
  return {
    matches: account.matches,
    favorites: account.favorites,
    pinned: account.pinned,
    plans: account.plans,
    official: account.official,
    weeks: account.weeks,
    extras: account.extras,
    cloud: account.cloud ? {
      revision: account.cloud.revision,
      updatedAt: account.cloud.updatedAt,
      ...(account.cloud.dismissedAt ? { dismissedAt: account.cloud.dismissedAt } : {}),
    } : undefined,
  };
}

export function mergeCloudAccount(account: Account, snapshot: CloudSyncSnapshot, cloud: CloudMeta): Account {
  const official: OfficialStats | undefined = snapshot.official
    ? mergeOfficialStats(account.official, snapshot.official)
    : account.official;
  const extras: AccountExtras | undefined = snapshot.extras || account.extras
    ? { ...account.extras, ...snapshot.extras }
    : undefined;
  const matches: Match[] = mergeMatches(account.matches, snapshot.matches);
  return {
    ...account,
    matches,
    favorites: unique([...account.favorites, ...snapshot.favorites]),
    pinned: unique([...account.pinned, ...snapshot.pinned]),
    plans: mergePlans(account.plans, snapshot.plans),
    official,
    weeks: mergeWeeks(account.weeks, snapshot.weeks),
    extras,
    cloud: {
      ...cloud,
      ...(account.cloud?.dismissedAt ? { dismissedAt: account.cloud.dismissedAt } : {}),
    },
  };
}
