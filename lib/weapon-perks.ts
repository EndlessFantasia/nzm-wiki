import { getPerkConfiguredAvailability } from "@/lib/perk-release";
import { isPreviewSeason } from "@/lib/content-preview";
import type { Perk } from "@/types";

export function resolveWeaponExclusivePerkChannel(
  weaponTag: unknown,
  activePreviewLabel: string | undefined,
): "current" | "preview" {
  return typeof weaponTag === "string" && activePreviewLabel !== undefined && weaponTag === activePreviewLabel
    ? "preview"
    : "current";
}

export function getWeaponExclusivePerks(
  perks: readonly Perk[],
  weaponName: string,
  channel: "current" | "preview" = "current",
) {
  const online: Perk[] = [];
  const offline: Perk[] = [];

  for (const perk of perks) {
    if (!perk.weaponNames?.includes(weaponName)) continue;
    if (perk.slug.startsWith("preview/") !== (channel === "preview")) continue;
    if (isPreviewSeason(perk.season) !== (channel === "preview")) continue;

    const availability = getPerkConfiguredAvailability(perk);
    if (availability === "online") online.push(perk);
    if (availability === "offline") offline.push(perk);
  }

  const compare = (a: Perk, b: Perk) =>
    a.slot - b.slot || a.name.localeCompare(b.name, "zh-CN");

  return { online: online.sort(compare), offline: offline.sort(compare) };
}
