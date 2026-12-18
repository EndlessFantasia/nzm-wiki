import type { Perk } from "@/types";
import { isDateKeyWithinPastDays } from "@/lib/date-key";
import { isPreviewSeason } from "@/lib/content-preview";
import s4NewPerks from "@/data/s4-new-perks.json";
import s45Perks from "@/data/release-preview/perks.json";

const s4NewItemIds = new Set(s4NewPerks.itemIds);
const s4SeasonLaunchItemIds = new Set(s4NewPerks.seasonLaunchItemIds);
const s4SuperItemIds = new Set(s4NewPerks.superItemIds);
const s45NewItemIds = new Set(s45Perks.new);
const s45ChangedItemIds = new Set(s45Perks.changed);

export type S4PerkLaunchGroup = "season-new" | "midseason-first" | "midseason-second" | "season-unreleased";

// 已核对的超级插件图标，仅用于图鉴分类，不用于推断插件身份。
const SUPER_PERK_ICONS = new Set([
  "1313209001",
  "1313210001",
  "1314193001",
  "1314206001",
  "1314212001-s45",
  "1315202001",
  "1315203001",
  "1315240001",
  "1315241001",
  "1315248001-s45",
  "1316194001",
  "1316195001",
  "1316196001",
  "1316197001",
  "1316219001",
  "1316220001",
]);

export function isSuperPerk(perk: Pick<Perk, "icon">): boolean {
  return perk.icon !== undefined && SUPER_PERK_ICONS.has(perk.icon);
}

/** First-launch membership is frozen; unreleased status comes from the live catalog. */
export function getS4PerkLaunchGroup(
  perk: Pick<Perk, "itemId" | "season" | "collectModItem" | "icon">,
): S4PerkLaunchGroup | undefined {
  if (perk.season === "s4.5" && perk.itemId && s45NewItemIds.has(perk.itemId)) {
    return isSuperPerk(perk) || getPerkConfiguredAvailability(perk) === "online"
      ? "midseason-second" : "season-unreleased";
  }
  if (perk.season !== "s4" || !perk.itemId || !s4NewItemIds.has(perk.itemId)) return undefined;
  if (getPerkConfiguredAvailability(perk) === "offline") {
    return s4SuperItemIds.has(perk.itemId) ? undefined : "season-unreleased";
  }
  return s4SeasonLaunchItemIds.has(perk.itemId) ? "season-new" : "midseason-first";
}

// 调整项同时保留原来的首发批次。
export function getLinglongPerkTag(perk: Perk) {
  if (s45ChangedItemIds.has(perk.itemId)) return "调整";
  if (getS4PerkLaunchGroup(perk) !== "midseason-second") return undefined;
  return isSuperPerk(perk) ? "超级插件" : "新增";
}

export const RECENT_PERK_WINDOW_DAYS = 7;

/** Configured collection state within a channel, including unpublished preview seasons. */
export function getPerkConfiguredAvailability(
  perk: Pick<Perk, "collectModItem">,
): "online" | "offline" {
  return perk.collectModItem === 1 ? "online" : "offline";
}

export function getPerkAvailability(
  perk: Pick<Perk, "collectModItem" | "season">,
): "preview" | "online" | "offline" {
  if (isPreviewSeason(perk.season)) return "preview";
  return getPerkConfiguredAvailability(perk);
}

export function isPerkRecent(
  perk: Pick<Perk, "collectModItem" | "releaseDate" | "season">,
  todayKey: string,
): boolean {
  return (
    getPerkAvailability(perk) === "online" &&
    isDateKeyWithinPastDays(
      perk.releaseDate,
      todayKey,
      RECENT_PERK_WINDOW_DAYS,
    )
  );
}
