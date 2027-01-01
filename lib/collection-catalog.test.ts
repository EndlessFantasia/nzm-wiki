import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  appearanceKey, emptyFilters, filterCollection, filterDropGroups, groupAppearances, groupDrops, groupSources, itemHref, itemKeywords,
  orderByEquipment, orderBySeries,
} from "./collection-catalog";
import { getCollections } from "./collection-data";
import { getAssetPath } from "./path";
import { requiredSlot } from "./weapon-catalog";
import { getWeaponSkins, standaloneSkins } from "./weapon-skins";
import { getAllResolvedWeapons } from "./weapons";

const collections = getCollections();

test("both confirmed ultimate character form pairs share one card without losing their own item IDs", async () => {
  const { characters } = await collections;
  const cards = groupAppearances(characters);
  assert.equal(cards.length, characters.length - 2);
  assert.deepEqual(cards.filter(card => card.forms.length > 1).map(card => card.forms.map(form => form.id)).sort(), [
    ["10001000048", "10001010048"], ["10002000044", "10002010044"],
  ]);
  for (const card of cards.filter(card => card.forms.length > 1)) {
    assert.equal(card.cover.id, card.key);
    assert.equal(card.forms[0].image === card.forms[1].image, false);
    assert.equal(card.forms[0].description === card.forms[1].description, false);
    const alternate = card.forms[1];
    const matched = filterCollection(characters, { ...emptyFilters, query: alternate.name });
    const filtered = groupAppearances(characters, matched);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].cover.id, alternate.id);
    assert.equal(filtered[0].forms.length, 2);
    assert.equal(appearanceKey(alternate), card.key);
    assert.equal(itemHref("characters", alternate.id), `/characters?item=${alternate.id}`);
  }
  const unrelated = { ...characters[0], id: "independent-ultimate" };
  assert.equal(groupAppearances([...characters, unrelated]).length, cards.length + 1);
});

test("quality comes first and series stay together within a quality", async () => {
  const data = await collections;
  const order = ["至臻", "超凡", "传说", "史诗", "稀有"];
  for (const items of Object.values(data)) {
    const ranks = items.map(item => order.indexOf(item.rarity));
    assert(ranks.every((rank, i) => rank >= 0 && (!i || rank >= ranks[i - 1])));
  }

  function adjacent(keys: string[]) {
    const groups = keys.filter((key, i) => key !== keys[i - 1]);
    assert.deepEqual(groups, [...new Set(groups)]);
  }
  const { characters, drops } = data;
  const skins = orderBySeries(data.skins);
  const trapSkins = orderBySeries(data.trapSkins);
  for (const rows of [skins, trapSkins]) {
    assert.deepEqual(orderByEquipment(rows).map(row => row.rarity), rows.map(row => row.rarity));
  }
  adjacent(trapSkins.map(item => `${item.rarity}/${item.series}`));
  adjacent(drops.map(item => `${item.rarity}/${item.category}`));
  adjacent(characters.map(item => `${item.rarity}/${item.character}`));
  for (const items of [characters, skins]) {
    adjacent(items.map(item => `${item.rarity}/${item.tags?.find(tag => tag.endsWith("联动")) ?? item.id}`));
  }
  adjacent(skins.map(item => `${item.rarity}/${item.name.split("-").at(-1)}`));
  assert.equal(skins.filter(item => item.name.endsWith("-航迹")).length, 4);
  const filtered = filterCollection(skins, { ...emptyFilters, query: "野草" });
  assert.deepEqual(filtered.map(item => item.rarity), ["传说", "传说", "史诗", "史诗"]);
});

test("weapon skins follow the weapon catalog and retain the detail page's variant order within each quality", async () => {
  const { skins } = await collections;
  const weapons = (await getAllResolvedWeapons("lc")).filter(w => getWeaponSkins(w.slug).length);
  for (const weapon of weapons) {
    const rows = skins.filter(item => item.weapon === weapon.slug);
    for (const row of rows) {
      assert.equal(row.slot, weapon.useType);
      assert.equal(row.weaponType, weapon.weaponType.value);
      assert.equal(row.element, weapon.element.value);
    }
    for (const rarity of new Set(rows.map(row => row.rarity))) {
      const variants = getWeaponSkins(weapon.slug).filter(item => !item.original && item.rarity === rarity);
      assert.deepEqual(rows.filter(row => row.rarity === rarity).map(row => row.id), variants.map(item => item.itemId));
    }
  }
  const linked = skins.filter(item => weapons.some(w => w.slug === item.weapon && w.rarity.value === item.rarity));
  const groups = linked.filter((row, i) => row.weapon !== linked[i - 1]?.weapon);
  assert.deepEqual(groups.map(row => row.weapon), weapons.filter(w => linked.some(row => row.weapon === w.slug)).map(w => w.slug));
  const [first] = skins;
  const lower = { ...first, rarity: "稀有" };
  assert.deepEqual(orderByEquipment([lower, first]), [first, lower]);
});

test("weapon skin filters handle unique and cross-slot types, including weapons without a detail page", async () => {
  const { skins } = await collections;
  assert(skins.every(row => row.slot && (row.slot === "装置枪" || (row.weaponType && row.element))));
  assert.equal(requiredSlot(skins, "手枪", new Set(["主武器"])), "副武器");
  assert.equal(requiredSlot(skins, "手枪", new Set()), undefined);
  assert.equal(requiredSlot(skins, "手枪", new Set(["主武器", "副武器"])), undefined);
  assert.equal(requiredSlot(skins, "火箭发射器", new Set(["近战武器"])), undefined);
  const arc = filterCollection(skins, {
    ...emptyFilters, slots: new Set(["主武器"]), weaponTypes: new Set(["机枪"]),
    elements: new Set(["电弧"]), rarities: new Set(["传说"]),
  });
  assert.deepEqual(new Set(arc.map(row => row.weapon)), new Set(["冥河之矛", "雷霆999"]));
  const rockets = filterCollection(skins, {
    ...emptyFilters, slots: new Set(["主武器", "副武器"]), weaponTypes: new Set(["火箭发射器"]), elements: new Set(["火焰"]),
  });
  assert.deepEqual(new Set(rockets.map(row => row.weapon)), new Set(["尖兵", "沙丘之怒"]));
  const sidearms = filterCollection(skins, { ...emptyFilters, query: "副武器 火箭发射器 火焰" });
  assert.deepEqual(sidearms, rockets.filter(item => item.weapon === "尖兵"));
  assert(itemKeywords(sidearms[0]).includes("火箭发射器"));
  const devices = filterCollection(skins, { ...emptyFilters, slots: new Set(["装置枪"]) });
  assert.deepEqual(new Set(devices.map(row => row.weapon)), new Set(["过载", "星尘", "装置枪"]));
  assert(devices.every(row => !row.element && !row.weaponType));
});

test("trap skins use placement before trap name and support combining placement with series", async () => {
  const { trapSkins } = await collections;
  const positions = ["地面", "墙壁", "天花板"];
  assert(trapSkins.every(row => row.position && positions.includes(row.position)));
  for (const [i, row] of trapSkins.entries()) {
    const prev = trapSkins[i - 1];
    if (prev?.rarity !== row.rarity) continue;
    assert(positions.indexOf(prev.position!) <= positions.indexOf(row.position!));
    if (prev.position === row.position) assert(prev.trap!.localeCompare(row.trap!, "zh-CN") <= 0);
  }
  const ground = filterCollection(trapSkins, { ...emptyFilters, series: "河洛科技", positions: new Set(["地面"]) });
  assert(ground.length && ground.every(row => itemKeywords(row).includes("地面")));
  assert.equal(filterCollection(trapSkins, { ...emptyFilters, series: "河洛科技", positions: new Set(["墙壁"]) }).length, 0);
});

test("all catalog entries have unique ids, images and valid in-catalog destinations", async () => {
  const data = await collections;
  const urls = new Set<string>();
  for (const kind of ["characters", "skins", "trapSkins", "drops"] as const) {
    const rows = data[kind];
    assert(rows.length > 0);
    for (const row of rows) {
      const href = itemHref(kind, row.id);
      assert(!urls.has(href), href);
      urls.add(href);
      for (const asset of [row.image, row.baseImage].filter(Boolean)) {
        const file = getAssetPath(asset!).slice((process.env.NEXT_PUBLIC_BASE_PATH ?? "").length);
        assert(existsSync(path.join("public", file)), file);
      }
    }
  }
  for (const row of Object.values(data).flat()) {
    for (const { href } of row.links) {
      if (href.includes("?item=")) assert(urls.has(href), href);
      else if (href.startsWith("/traps/")) {
        const [, slug, id] = /^\/traps\/([^/#]+)(?:#trap-skin-(\d+))?$/.exec(href) ?? [];
        assert(slug && existsSync(path.join("data/traps", decodeURIComponent(slug) + ".mdx")), href);
        if (id) assert(data.trapSkins.some(s => s.trap === decodeURIComponent(slug) && s.id === id), href);
      } else {
        const [, slug, id] = /^\/weapons\/(?:td\/)?([^/#]+)(?:#weapon-skin-(\d+))?$/.exec(href) ?? [];
        assert(slug && existsSync(path.join("data/weapons", decodeURIComponent(slug) + ".mdx")), href);
        if (id) assert(getWeaponSkins(decodeURIComponent(slug)).some(s => s.itemId === id), href);
      }
    }
  }
});

test("character and visual item links work both ways, without inventing weapon pages", async () => {
  const { skins, characters, drops } = await collections;
  for (const [kind, id, reward] of [
    ["characters", "10001000042", "10001000042"],
    ["skins", "20103000039", "20801030039"],
    ["skins", "20116000020", "20801160020"],
  ] as const) {
    const row = (kind === "skins" ? skins : characters).find(entry => entry.id === id);
    assert(row?.links.some(link => link.href === itemHref("drops", reward)), id);
    assert(drops.find(drop => drop.id === reward)?.links.some(link => link.href === itemHref(kind, id)), reward);
  }
  assert(skins.find(item => item.id === "20103000039")?.access.some(text => text.includes("月海火线")));
  assert(!skins.find(item => item.id === "20113000068")?.links.some(link => link.href.startsWith("/drops")));
  for (const [name, [original, ...rest]] of Object.entries(standaloneSkins)) {
    assert(original.original && rest.length > 0);
    const entries = skins.filter(item => item.weapon === name);
    assert.equal(entries.length, rest.length);
    assert(entries.every(item => item.baseImage?.endsWith(`/${original.itemId}.png`)));
    assert(!entries.some(item => item.links.some(link => link.href.startsWith("/weapons/"))));
  }
});

test("trap skins keep original comparisons and only link the matching drop ID", async () => {
  const { trapSkins, drops } = await collections;
  const rewards = drops.filter(row => row.category === "陷阱涂装");
  assert(rewards.length >= 4);
  for (const reward of rewards) {
    const skin = trapSkins.find(entry => entry.id === reward.id);
    assert(skin?.trap, reward.name);
    assert(skin.links.some(link => link.href === itemHref("drops", reward.id)));
    assert(reward.links.some(link => link.href === itemHref("trapSkins", skin.id)));
    assert(!reward.links.some(link => link.href.includes("/weapons/")));
  }
  assert(trapSkins.every(item => item.baseImage && item.image !== item.baseImage));
  const rose = filterCollection(trapSkins, { ...emptyFilters, group: "防空导弹", query: "蔷薇" });
  assert.deepEqual(rose.map(row => row.id), ["40601000031"]);
  assert.equal(filterCollection(trapSkins, { ...emptyFilters, series: "蔷薇" })[0].id, "40601000031");
  const joint = { ...emptyFilters, series: "河洛科技", tags: new Set(["灵笼联动"]) };
  assert(filterCollection(trapSkins, joint).length > 0);
  assert.equal(filterCollection(trapSkins, { ...joint, series: "星光之约" }).length, 0);
  const charm = drops.find(row => row.id === "20802000170");
  assert(charm && !charm.links.some(link => link.href.startsWith("/traps/")));
  const cannon = drops.find(row => row.id === "40305080023");
  assert(cannon?.links.some(link => link.href === "/traps/" + encodeURIComponent("歼灭者")));
});

test("the same map, boss and difficulty must match within one settlement", async () => {
  const { drops } = await collections;
  const chroma = drops.filter(item => item.id === "20113000075");
  const map = "银河战舰", boss = "战斗天使";
  assert.equal(filterCollection(chroma, { ...emptyFilters, map, difficulty: "挑战", boss }).length, 0);
  assert.equal(filterCollection(chroma, { ...emptyFilters, query: "银河战舰 战斗天使 挑战" }).length, 0);
  const all = filterCollection(chroma, { ...emptyFilters, map, boss, difficulty: "英雄" });
  assert.equal(all.length, 1);
  assert.deepEqual(all[0].sources, [{ map, boss, difficulty: "英雄" }]);
  const hut = drops.find(row => row.id === "10001000042")!;
  assert.deepEqual(groupSources(hut.sources!), [{
    map: "昆仑神宫",
    stages: [{ boss: "“蛇神”", current: ["英雄", "炼狱", "折磨"], history: ["超限"] }],
  }]);
});

test("drop previews count distinct maps and keep every boss and difficulty paired", async () => {
  const { drops } = await collections;
  const thunder = drops.find(item => item.name === "雷霆999")!;
  const maps = groupSources(thunder.sources!);
  assert.equal(maps.length, 30);
  assert.deepEqual(maps.slice(0, 2).map(row => row.map), ["20号星港", "20号星港·枢阵地"]);
  assert.deepEqual(maps[0].stages, [
    { boss: "", current: ["普通", "困难", "挑战", "自由挑战"], history: [] },
    { boss: "重力使徒", current: ["英雄", "炼狱"], history: [] },
  ]);
  const [filtered] = filterCollection([thunder], { ...emptyFilters, map: "20号星港", boss: "重力使徒" });
  assert.deepEqual(groupSources(filtered.sources!), [{ map: "20号星港", stages: [maps[0].stages[1]] }]);

  for (const item of drops) {
    const rows = groupSources(item.sources!);
    assert.equal(rows.length, new Set(item.sources!.map(row => row.map)).size, item.name);
    const expanded = rows.flatMap(({ map, stages }) => stages.flatMap(({ boss, current, history }) => [
      ...current.map(difficulty => ({ map, boss, difficulty })),
      ...history.map(difficulty => ({ map, boss, difficulty, historical: true })),
    ]));
    assert.equal(expanded.length, item.sources!.length, item.name);
    assert.deepEqual(new Set(expanded), new Set(item.sources), item.name);
  }
});

test("history is scoped to a single entrance and keeps overlapping items in both groups", async () => {
  const { drops } = await collections;
  const current = filterCollection(drops, { ...emptyFilters, entrance: "常规入口" });
  const history = filterCollection(drops, { ...emptyFilters, entrance: "历史入口" });
  for (const rows of [current, history]) assert(rows.some(item => item.id === "20802020017"));
  assert(current.every(item => item.sources?.every(source => !source.historical)));
  assert(history.every(item => item.sources?.every(source => source.historical)));
  assert(!current.some(item => item.name === "帅杰克"));
  assert(history.some(item => item.name === "帅杰克"));
});

test("sharing a drop row requires the same quality, type and complete set of settlements", async () => {
  const { drops } = await collections;
  const groups = groupDrops(drops);
  assert.deepEqual(groups.flat().map(row => row.id).sort(), drops.map(row => row.id).sort());
  for (const [first, ...rest] of groups) {
    for (const row of rest) {
      assert.equal(row.rarity, first.rarity);
      assert.equal(row.category, first.category);
      assert.deepEqual(row.sources, first.sources);
    }
  }
  const shared = groups.find(rows => rows.some(item => item.name === "雷霆999"))!;
  assert(shared.some(item => item.name === "裁决之眼"));
  assert(!shared.some(item => ["四维势", "火山口"].includes(item.name)));
  const filtered = filterDropGroups(groups, { ...emptyFilters, map: "20号星港", difficulty: "英雄" });
  const thunder = filtered.find(rows => rows.some(item => item.name === "雷霆999"))!;
  assert.deepEqual(thunder[0].sources, [{ map: "20号星港", boss: "重力使徒", difficulty: "英雄" }]);
  assert(!thunder.some(item => item.name === "四维势"));

  // “影”同时命中雷霆之影的名称和丛林魅影的地图名，两种结果不能共用地点。
  const matched = filterDropGroups([shared], { ...emptyFilters, query: "影" });
  assert.equal(matched.length, 2);
  assert(matched.some(rows => rows.length === 1 && rows[0].name === "雷霆之影"));
  const other = matched.find(rows => rows.length > 1)!;
  assert(other.every(row => row.sources!.every(source => source.map === "丛林魅影")));
});

test("multi-select filters, mixed-width search and original comparison", async () => {
  const { skins, characters } = await collections;
  const roles = filterCollection(characters, {
    ...emptyFilters, group: "金战云", rarities: new Set(["稀有", "超凡"]),
  });
  assert.equal(roles.length, 2);
  assert.equal(filterCollection(characters, { ...emptyFilters, query: "ｊＡＳＯＮ" })[0].name, "Jason");
  const tagged = filterCollection(skins, { ...emptyFilters, tags: new Set(["典藏"]), query: "典藏" });
  assert(tagged.length && tagged.length < skins.length);
  assert(tagged.every(skin => skin.tags?.includes("典藏")));
  assert(skins.every(item => item.baseImage && item.image !== item.baseImage));
});
