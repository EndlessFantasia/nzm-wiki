import assert from "node:assert/strict";
import test from "node:test";
import { getAllBosses } from "../lib/bosses";
import { getBossHealth, isBossDifficulty } from "../lib/boss-health";
import { CATALOG_PROPS, sculptureHealth, type AreaSupplement } from "../lib/enemy-area-health";
import raw from "../data/enemies/lc/area-health.json";
import layout from "../data/enemies/lc/monsters/map-layout.json";
import { LEVELS, PROFILE_OBJECTS } from "./enemy-area-sources";
import { bossValue } from "./import-enemy-areas";
import { verifyLevel } from "./verify-enemy-scenes";

const rows = raw as AreaSupplement[];

test("地图补充数据的每一项均关联有效入口，独立复算所有可拆分的血量", () => {
  let archived = 0;
  const keys = new Set<string>();
  for (const row of rows) {
    const key = [row.map, row.area, row.id, row.phase, row.title].join("/");
    assert.ok(!keys.has(key), key);
    keys.add(key);
    for (const [difficulty, value] of Object.entries(row.values)) {
      const entry = layout.find(e => e.map === row.map && e.difficulty === difficulty);
      assert.ok(entry, key);
      if ("archived" in value) {
        assert.ok(entry.historical);
        assert.deepEqual(Object.keys(value), ["health", "archived"]);
        archived++;
      } else {
        assert.ok(entry.areas.includes(row.area), key);
        assert.ok(row.base && value.plan_id && value.max_health > 0 && value.plan_health > 0);
        assert.equal(Math.round(row.base * value.plan_health * value.max_health), value.health, key);
      }
    }
  }
  assert.equal(archived, 9);
});

test("47 个首领档案逐关对应所有难度，变体与多阶段分开，同一阶段不得跨区重复", async () => {
  const bosses = await getAllBosses();
  let checked = 0;
  for (const entry of layout) {
    assert.ok(isBossDifficulty(entry.difficulty));
    const difficulty = entry.difficulty;
    for (const boss of bosses.filter(b => [b.map].flat().includes(entry.map))) {
      const health = getBossHealth(boss, difficulty);
      if (health === "unsupported") continue;
      const phases = rows.filter(r => r.map === entry.map && r.slug === boss.slug && r.values[difficulty]
        && r.variant !== "白" && r.variant !== "伞").sort((a, b) => a.phase! - b.phase!);
      assert.deepEqual(phases.map(r => r.values[difficulty]!.health), health);
      checked += phases.length;
    }
  }
  assert.equal(checked, 214);
  assert.deepEqual(rows.filter(r => r.title === "鬼面将军").map(r => r.area), ["城堡", "铸剑池"]);
  assert.deepEqual(rows.filter(r => r.title === "鬼舞樱").map(r => r.id), [18406071, 18407071]);
  assert.deepEqual(rows.filter(r => r.title === "磁电双娇").map(r => r.id), [18421171, 18421172]);
  const historical = rows.filter(r => r.area === "区域待核实");
  assert.equal(historical.length, 6);
  assert.ok(historical.every(r => r.map === "丛林魅影" && r.values.overlimit && !r.values.heroic));
});

test("现役血量漂移直接报错，不能把历史值或新倍率拼到现役", () => {
  const plan = { health: 10, plan_id: 42, max_health: 5, plan_health: 2 };
  assert.throws(() => bossValue(8, plan, false, "fixture"), /drift/);
  assert.throws(() => bossValue(10, undefined, false, "fixture"), /drift/);
  assert.deepEqual(bossValue(8, plan, true, "fixture"), { health: 8, archived: true });
  assert.equal(bossValue(10, plan, false, "fixture"), plan);
});

test("场景物件按关卡和实际实例编号核对，不借用类默认值或其他区域的同号倍率", () => {
  const tower = LEVELS.find(s => s.area === "九层妖塔")!;
  const actors = tower.objects.map(o => ({
    Name: "placed", Type: o.blueprint.split("/").pop() + "_C",
    Template: { ObjectPath: `NZM/Content/Blueprints/GPE/Units/${o.blueprint}.0` },
    Properties: { NZHealthData: {}, GPEUniqueID: o.id },
  }));
  verifyLevel(tower, actors);
  actors[1].Properties.GPEUniqueID = 18000015;
  assert.throws(() => verifyLevel(tower, actors), /GPEUniqueID/);
  const at = (area: string, id: number) => rows.find(r => r.area === area && r.id === id)!;
  assert.equal(at("九层妖塔", 18000020).values.heroic?.health, 19500);
  assert.equal(at("九层妖塔", 18000021).values.heroic?.health, 146250);
  assert.equal(at("跨海公路", 18000010).values.heroic?.health, 45000);
  assert.equal(at("生化工厂", 18000010).values.heroic?.health, 180000);
  assert.equal(at("生化工厂", 18000011).values.overlimit?.health, 3302);
  assert.equal(at("达摩寺", 18000019).values.heroic, undefined);
  assert.deepEqual(at("博物馆", 18000019).values, {});
  assert.deepEqual(at("飞船残骸", 18802071).values, {});
  assert.equal(at("飞船残骸", 18802071).base, 0.45);
  assert.equal(rows.filter(r => r.origin === "level").length, 25);
  assert.deepEqual(new Set(PROFILE_OBJECTS.map(([id]) => id)), new Set(Object.keys(CATALOG_PROPS).map(Number)));
  assert.equal(sculptureHealth(1190000), 35700);
  assert.equal(sculptureHealth(1309000), 39270);
  assert.equal(sculptureHealth(undefined), undefined);
});
