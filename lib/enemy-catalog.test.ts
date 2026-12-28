import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { getAllBosses } from "./bosses";
import { getHunterMonsters } from "./hunter-monsters";
import { getAllTDEnemies, tdEnemyToEnemy } from "./td-enemies";
import { getAssetPath } from "./path";
import { enemyHealth, enemyStages, filterEnemies, historicalMap, makeEnemyIndex, type EnemyFilters } from "./enemy-catalog";

const index = Promise.all([getAllBosses(), getAllTDEnemies()])
  .then(([bosses, enemies]) => makeEnemyIndex(bosses, getHunterMonsters(), enemies.map(tdEnemyToEnemy)));

async function select(filters: Partial<EnemyFilters>) {
  const { entries } = await index;
  return filterEnemies(entries, { map: "", area: "", kind: "", query: "", ...filters });
}

test("每个敌人只链接一个独立档案，当前地图优先，头像均能读到站内 WebP", async () => {
  const { entries, maps } = await index;
  assert.equal(entries.length, 283);
  assert.equal(new Set(entries.map(entry => entry.href)).size, entries.length);
  assert.equal(maps.hunter.length, 12);
  assert.equal(maps.tower.length, 6);
  assert.equal(maps.hunter[0], "黑暗复活节");
  assert.deepEqual(maps.hunter.filter(historicalMap), ["大都会", "销金之城"]);
  assert.equal(entries.filter(entry => !entry.image).length, 17);
  for (const entry of entries) {
    const pathname = decodeURIComponent(entry.href).replace(/^\/bosses\//, "/enemies/lc/boss/");
    assert.ok(fs.existsSync(path.join("data", pathname + ".mdx")), entry.href);
    assert.ok(entry.maps.length > 0);
    assert.ok(entry.maps.every(name => (entry.source === "td" ? maps.tower : maps.hunter).includes(name)));
    if (!entry.image) continue;
    const asset = getAssetPath(entry.image).slice((process.env.NEXT_PUBLIC_BASE_PATH ?? "").length);
    assert.ok(fs.existsSync(path.join("public", asset)), asset);
  }
});

test("联动地图支持别名，共用首领与不同身份的同名首领各自只计一次", async () => {
  const canonical = await select({ map: "大都会x灵笼" });
  assert.equal(canonical.length, 24);
  for (const query of ["大都会×灵笼", "灵笼大都会"]) {
    const matches = await select({ query });
    assert.deepEqual(new Set(matches.map(row => row.href)), new Set(canonical.map(row => row.href)));
  }
  const bosses = await select({ query: "金牌打手", kind: "boss" });
  assert.equal(bosses.length, 2);
  assert.equal(bosses.find(entry => entry.data.slug === "金牌打手")?.maps.length, 2);
  assert.equal((await select({ query: "金牌打手", map: "丛林魅影" }))[0].data.slug, "金牌打手（丛林魅影）");
  assert.equal((await select({ query: "18413174" }))[0].data.title, "黑暗天使");
  assert.equal((await select({ query: "玛雅神像" }))[0].data.title, "黑暗天使");
  const dogs = await select({ query: "蛇狗" });
  assert.equal(dogs.length, 2);
  assert.ok(dogs.every(row => row.duplicate && row.source === "monsters" && row.data.monster_id));
});

test("地图、区域、难度和多个关键词必须落在同一条出现记录", async () => {
  const nurse = (await select({ query: "护士", map: "大都会", area: "下水道" }))[0];
  assert.equal(enemyHealth(nurse, "overlimit").label, "893");
  assert.equal(enemyHealth(nurse, "heroic").label, "待核实");
  assert.equal((await select({ query: "护士 巴黎2区", map: "大都会" })).length, 0);
  assert.equal((await select({ query: "护士 下水道", map: "黑暗复活节" })).length, 0);
  assert.equal((await select({ query: "护士", area: "工厂", map: "大都会" })).length, 1);
  assert.equal(enemyHealth((await select({ query: "护士", map: "大都会" }))[0], "overlimit").label, "893–1,190");
  const unsupported = (await select({ map: "冰点源起" })).find(entry => entry.source === "monsters")!;
  assert.equal(enemyHealth(unsupported, "overlimit").label, "无此难度");
});

test("关卡列表只展示符合条件的地图和区域，跨区条目按身份计数", async () => {
  const filtered = await select({ query: "护士" });
  const result = enemyStages(filtered, "overlimit", "", "");
  assert.equal(result.count, 1);
  assert.equal(result.groups.length, 3);
  for (const group of result.groups) for (const section of group.sections) {
    assert.equal(section.entries.length, 1);
    const [entry] = section.entries;
    assert.equal(entry.data.appearances.length, 1);
    assert.equal(entry.data.appearances[0].area, section.area);
    assert.deepEqual(entry.maps, [group.name]);
  }
  const unsupported = enemyStages(await select({ map: "冰点源起" }), "overlimit", "冰点源起", "");
  assert.equal(unsupported.count, 0);
  assert.equal(unsupported.groups[0].supported, false);
});

test("塔防同名身份按地图拆分，基础血量不折算为关卡血量", async () => {
  const rows = await select({ query: "io量产型" });
  assert.equal(rows.length, 2);
  const [cruise] = await select({ query: "13113041" });
  assert.deepEqual(cruise.maps, ["失落游轮"]);
  assert.equal(enemyHealth(cruise, "heroic").label, "1,000");
  assert.equal(enemyHealth((await select({ query: "量产型", map: "空间站" }))[0], "heroic").label, "2,000");
  const [angel] = await select({ map: "银河战舰", query: "战斗天使" });
  assert.deepEqual(enemyHealth(angel, "heroic"), { title: "基础血量", label: "800,000", partial: false });
});
