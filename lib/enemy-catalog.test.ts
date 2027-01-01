import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { getAllBosses } from "./bosses";
import { getHunterMonsters } from "./hunter-monsters";
import { getAllTDEnemies, tdEnemyToEnemy } from "./td-enemies";
import { getAssetPath } from "./path";
import { BOSS_DIFFICULTIES } from "./boss-health";
import { enemyAreaHealth, enemyAreaOptions, enemyHealth, enemyStages, filterEnemies, historicalMap, makeEnemyIndex, type EnemyFilters } from "./enemy-catalog";
import type { BossDifficulty } from "@/types";

const index = Promise.all([getAllBosses(), getAllTDEnemies()])
  .then(([bosses, enemies]) => makeEnemyIndex(bosses, getHunterMonsters(), enemies.map(tdEnemyToEnemy)));

async function select(filters: Partial<EnemyFilters>, difficulty: BossDifficulty = "torment") {
  const { entries } = await index;
  return filterEnemies(entries, { map: "", area: "", kind: "", query: "", ...filters }, difficulty);
}

test("每个敌人只链接一个独立档案，当前地图优先，头像均能读到站内 WebP", async () => {
  const { entries, maps } = await index;
  assert.equal(entries.length, 285);
  assert.equal(new Set(entries.map(entry => entry.href)).size, entries.length);
  assert.equal(maps.hunter.length, 12);
  assert.equal(maps.tower.length, 6);
  assert.equal(maps.hunter[0], "黑暗复活节");
  assert.deepEqual(maps.hunter.filter(historicalMap), ["大都会", "销金之城"]);
  assert.equal(entries.filter(entry => !entry.image).length, 18);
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
  assert.equal(canonical.length, 14);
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
  assert.ok(dogs.every(row => row.source === "monsters" && row.data.monster_id));
  assert.equal(new Set(dogs.map(row => row.href)).size, 2);
});

test("达摩寺的分裂达达按难度区分身份，保留按 ID 直查的能力", async () => {
  const filter = { map: "樱之渊", area: "达摩寺", query: "分裂达达" };
  const torment = await select(filter, "torment");
  assert.equal(torment.length, 1);
  assert.equal(torment[0].kind, "elite");
  assert.equal(enemyHealth(torment[0], "torment").label, "44,100");
  const overlimit = await select(filter, "overlimit");
  assert.deepEqual(overlimit.map(row => row.kind), ["elite", "captain", "captain"]);
  assert.equal(new Set(overlimit.map(row => row.href)).size, 3);
  for (const entry of overlimit) {
    assert.ok(entry.source === "monsters");
    const byId = await select({ ...filter, query: String(entry.data.monster_id) }, "overlimit");
    assert.deepEqual(byId.map(row => row.href), [entry.href]);
  }
});

test("地图、区域、难度和多个关键词必须落在同一条出现记录", async () => {
  // 丧尸的简介提到大都会，但巴黎1区只属于黑暗复活节。
  assert.deepEqual(await select({ query: "大都会 巴黎1区" }), []);
  assert.ok((await select({ query: "翡翠剂 巴黎1区" })).some(entry => entry.data.slug === "丧尸"));
  const filter = { query: "护士", map: "大都会", area: "下水道" };
  const [nurse] = await select(filter, "overlimit");
  assert.equal(enemyHealth(nurse, "overlimit").label, "893");
  assert.deepEqual(await select(filter, "heroic"), []);
  assert.equal((await select({ query: "护士 巴黎2区", map: "大都会" })).length, 0);
  assert.equal((await select({ query: "护士 下水道", map: "黑暗复活节" })).length, 0);
  assert.equal((await select({ query: "护士", area: "工厂", map: "大都会" }, "overlimit")).length, 1);
  assert.equal(enemyHealth((await select({ query: "护士", map: "大都会" }, "overlimit"))[0], "overlimit").label, "893–1,190");
  const unsupported = (await select({ map: "冰点源起" })).find(entry => entry.source === "monsters")!;
  assert.equal(enemyHealth(unsupported, "overlimit").label, "无此难度");
});

test("关卡列表只展示符合条件的地图和区域，跨区条目按身份计数", async () => {
  const filtered = await select({ query: "护士" }, "overlimit");
  const result = enemyStages(filtered, "overlimit", "", "");
  assert.equal(result.count, 1);
  assert.equal(result.groups.length, 2);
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

test("大都会联动只列有本难度出场依据的区域，切换难度后不擅自扩大选区", async () => {
  const map = "大都会x灵笼";
  const { entries } = await index;
  assert.deepEqual(enemyAreaOptions(entries, map, "torment"), ["博物馆", "工厂", "花萼兽"]);
  assert.ok(enemyAreaOptions(entries, map, "torment", "下水道").includes("下水道"));
  assert.deepEqual(await select({ map, area: "下水道" }), []);
  assert.ok(!enemyAreaOptions(entries, map, "torment", "不存在").includes("不存在"));
  const filters = { map, kind: "elite", query: "暴走狂尸" };
  const [enemy] = await select(filters);
  assert.deepEqual(enemyAreaHealth(enemy, map, "torment"), [
    { area: "工厂", health: 31500 },
    { area: "花萼兽", health: 42000 },
  ]);
  assert.deepEqual(await select({ ...filters, area: "博物馆" }), []);
  assert.ok((await select({ ...filters, area: "博物馆" }, "overlimit")).length);
  const [factory] = await select({ ...filters, area: "工厂" });
  for (const [difficulty, health] of [["heroic", 15750], ["inferno", 24990], ["torment", 31500], ["overlimit", 11662]] as const) {
    assert.deepEqual(enemyAreaHealth(factory, map, difficulty), [{ area: "工厂", health }]);
  }
  assert.equal((await select({ ...filters, area: "下水道" })).length, 0);
  assert.deepEqual(enemyAreaHealth(factory, "大都会", "torment"), []);
  assert.deepEqual(enemyAreaOptions(entries, "20号星港", "torment"), []);
  assert.deepEqual(enemyAreaOptions(entries, "黑暗复活节", "overlimit"), []);
});

test("灵笼折磨队长不混入超限记录，按敌人与按关卡计数一致", async () => {
  const map = "大都会x灵笼";
  const results = await select({ map, kind: "captain" });
  const rows = results.flatMap(entry => enemyAreaHealth(entry, map, "torment")
    .map(row => [entry.data.title, row.area, row.health]));
  assert.deepEqual(rows, [
    ["刺鳗", "花萼兽", 18000], ["地吼", "花萼兽", 120000],
    ["腥荭异变丧尸", "博物馆", 22500], ["腥荭异变丧尸", "工厂", 22500],
  ]);
  assert.equal(results.length, 3);
  const stages = enemyStages(results, "torment", map, "");
  assert.equal(stages.count, 3);
  assert.deepEqual(stages.groups[0].sections.map(s => s.entries.length), [1, 1, 2]);
  assert.equal((await select({ map, kind: "captain" }, "overlimit")).length, 7);
});

test("推算值精确绑定身份、难度和区域，选区、摘要和关卡视图保留标记", async () => {
  const map = "大都会x灵笼";
  const dogs = await select({ map, area: "花萼兽", query: "蛇狗" });
  assert.deepEqual(dogs.map(e => e.source === "monsters" && e.data.monster_id), [14507031, 14507033]);
  assert.deepEqual(dogs.flatMap(e => enemyAreaHealth(e, map, "torment")), [
    { area: "花萼兽", health: 1031, estimated: true }, { area: "花萼兽", health: 2062, estimated: true },
  ]);
  const [dog] = await select({ map, area: "花萼兽", query: "蛇狗" }, "overlimit");
  assert.deepEqual(enemyAreaHealth(dog, map, "overlimit"), [{ area: "花萼兽", health: 860 }]);
  const [giant] = await select({ query: "巨型丧尸 巴黎2区" });
  assert.deepEqual(giant.maps, ["黑暗复活节"]);
  assert.deepEqual(enemyHealth(giant, "torment"), { title: "血量", label: "18,000", partial: false, estimated: true });
  const stage = enemyStages([giant], "torment", "黑暗复活节", "巴黎2区").groups[0].sections[0];
  assert.deepEqual(enemyAreaHealth(stage.entries[0], "黑暗复活节", "torment"),
    [{ area: "巴黎2区", health: 18000, estimated: true }]);
  assert.deepEqual(await select({ query: "18104032" }), []);
});

test("选区只显示本区首领阶段，保留同名变体与区域不明的历史记录", async () => {
  const map = "樱之城";
  for (const [area, phase] of [["城堡", "第 1 阶段"], ["铸剑池", "第 2 阶段"]]) {
    const result = await select({ kind: "boss", map, area });
    assert.equal(result.length, 1);
    assert.equal(result[0].data.title, "鬼面将军");
    assert.deepEqual(enemyAreaHealth(result[0], map, "torment"), [{ area, health: 7776000, phase }]);
  }
  const [twins] = await select({ kind: "boss", map, area: "日式街道" });
  assert.deepEqual(enemyAreaHealth(twins, map, "torment").map(row => row.phase), ["扇", "伞"]);
  const filters = { kind: "boss", map: "丛林魅影", area: "区域待核实" };
  assert.equal((await select(filters)).length, 0);
  const historical = await select(filters, "overlimit");
  assert.equal(historical.flatMap(e => enemyAreaHealth(e, filters.map, "overlimit")).length, 6);
  assert.deepEqual((await select({ map: "大都会x灵笼", kind: "boss", area: "工厂" })).map(e => e.data.slug), ["金牌打手"]);
});

test("逐区筛选覆盖所有已发布血量，单条记录不得重复或串区", async () => {
  const { entries, maps } = await index;
  const verified = { monsters: 0, bosses: 0 };
  for (const map of maps.hunter) {
    for (const { value: difficulty } of BOSS_DIFFICULTIES) {
      for (const area of enemyAreaOptions(entries, map, difficulty)) {
        const matches = filterEnemies(entries, { map, area, query: "", kind: "" }, difficulty);
        assert.ok(matches.length);
        for (const entry of matches) {
          assert.ok(entry.source !== "td");
          const rows = enemyAreaHealth(entry, map, difficulty);
          assert.ok(rows.length && rows.every(r => r.area === area));
          if (entry.source === "monsters") {
            assert.equal(rows.length, 1);
            assert.equal(rows[0].health, entry.data.appearances[0].health[difficulty]);
          }
          verified[entry.source] += rows.filter(r => r.health !== undefined).length;
        }
      }
    }
  }
  assert.deepEqual(verified, { monsters: 1775, bosses: 222 });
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
