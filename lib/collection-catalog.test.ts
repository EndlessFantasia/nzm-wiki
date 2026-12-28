import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { emptyFilters, filterCollection, filterDropGroups, groupDrops, groupSources, itemHref } from "./collection-catalog";
import { getCollections } from "./collection-data";
import { getAssetPath } from "./path";
import { getWeaponSkins, standaloneSkins } from "./weapon-skins";

const collections = getCollections();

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
  const { characters, skins, trapSkins, drops } = data;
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
