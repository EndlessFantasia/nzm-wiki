import characters from "@/data/collections/characters.json";
import drops from "@/data/collections/drops.json";
import trapSkins from "@/data/collections/trap-skins.json";
import { itemHref, orderBySeries, type CatalogKind, type CollectionItem } from "./collection-catalog";
import { getWeaponSkins, standaloneSkins, type WeaponSkin } from "./weapon-skins";
import { getAllResolvedWeapons } from "./weapons";

export async function getCollections() {
  const [hunter, tower] = await Promise.all([getAllResolvedWeapons("lc"), getAllResolvedWeapons("td")]);
  const weapons = new Map([...tower, ...hunter].map(w => [w.slug, w]));
  const weaponLinks = new Map<string, string>();
  const skins: CollectionItem[] = [];
  const skinDrops = new Map<string, CollectionItem>();
  function addSkins(weapon: string, [base, ...variants]: WeaponSkin[], path?: string) {
    if (base && path) weaponLinks.set(base.itemId, path);
    for (const skin of variants) {
      const entry: CollectionItem = {
        id: skin.itemId, name: skin.name, weapon,
        image: `/icons/weapon-skins/${skin.itemId}.png`,
        baseImage: `/icons/weapon-skins/${base.itemId}.png`,
        rarity: skin.rarity, tags: skin.tags.map(tag => tag.name),
        description: skin.description, story: skin.story, access: skin.access,
        links: path ? [{ label: `查看武器 · ${weapon}`, href: `${path}#weapon-skin-${skin.itemId}` }] : [],
      };
      skins.push(entry);
      skinDrops.set(skin.itemId, entry);
      if (skin.visualItemId) skinDrops.set(skin.visualItemId, entry);
    }
  }
  for (const [slug, weapon] of weapons) {
    const href = `/weapons/${weapon.table === "td" ? "td/" : ""}${encodeURIComponent(slug)}`;
    if (weapon.raw.item?.ItemID) weaponLinks.set(String(weapon.raw.item.ItemID), href);
    addSkins(slug, getWeaponSkins(slug), href);
  }
  for (const [name, group] of Object.entries(standaloneSkins)) addSkins(name, group);
  skins.sort((a, b) => a.weapon!.localeCompare(b.weapon!, "zh-CN"));
  const trapLinks = new Map<string, string>();
  const result: Record<CatalogKind, CollectionItem[]> = {
    characters: characters.map(row => ({ ...row, links: [] })),
    skins,
    trapSkins: trapSkins.map(({ trapItemId, tags: [series, ...tags], ...row }) => {
      const path = `/traps/${encodeURIComponent(row.trap)}`;
      if (trapItemId) trapLinks.set(trapItemId, path);
      return {
        ...row, series, tags,
        links: [{ label: `查看陷阱 · ${row.trap}`, href: `${path}#trap-skin-${row.id}` }],
      };
    }),
    drops: drops.map(row => ({ ...row, links: [] })),
  };

  // 按实际奖励 ID 关联。武器涂装可能引用外观本身或对应的涂装道具。
  const roles = new Map(result.characters.map(item => [item.id, item]));
  const traps = new Map(result.trapSkins.map(item => [item.id, item]));
  for (const drop of result.drops) {
    const weapon = weaponLinks.get(drop.id);
    if (weapon) drop.links.push({ label: "查看武器详情", href: weapon });
    const trap = trapLinks.get(drop.id);
    if (trap) drop.links.push({ label: "查看陷阱详情", href: trap });
    const item = roles.get(drop.id) ?? skinDrops.get(drop.id) ?? traps.get(drop.id);
    if (item) {
      item.links.push({ label: "查看掉落地点", href: itemHref("drops", drop.id) });
      drop.links.push({
        label: item.character ? "查看角色外观" : `查看涂装 · ${item.weapon ?? item.trap}`,
        href: itemHref(item.character ? "characters" : item.trap ? "trapSkins" : "skins", item.id),
      });
    }
  }
  result.skins = orderBySeries(result.skins);
  result.trapSkins = orderBySeries(result.trapSkins);
  result.characters = orderBySeries(result.characters);
  result.drops = orderBySeries(result.drops);
  return result;
}
