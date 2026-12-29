import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { getHunterMonsters } from "./hunter-monsters";
import { summarizeMonsterHealth, type MonsterAppearance } from "./hunter-monster-health";
import evidence from "../data/enemies/lc/monsters/evidence.json";
import type { BossDifficulty } from "../types";
import layout from "../data/enemies/lc/monsters/map-layout.json";
import history from "../data/enemies/lc/monsters/historical-health.json";
import { LC_MAPS } from "./lc-maps";

type HealthRecord = (typeof evidence.monsters)[number]["records"][number];

test("血量摘要保留区域差异，仅统计该难度有出场证据的行", () => {
  const rows: MonsterAppearance[] = [
    { map: "大都会", area: "下水道", health: { overlimit: 1548 }, source_plans: { overlimit: 40171 } },
    { map: "大都会", area: "工厂", health: { overlimit: 2064 }, source_plans: { overlimit: 40173 } },
    { map: "大都会", area: "未知区域", health: {}, source_plans: {} },
  ];
  assert.deepEqual(summarizeMonsterHealth(rows, "overlimit"), { label: "1,548–2,064", partial: false, estimated: false });
  assert.deepEqual(summarizeMonsterHealth(rows, "heroic"), { label: "待核实", partial: false });
  rows[2].source_plans.overlimit = 40174;
  assert.deepEqual(summarizeMonsterHealth(rows, "overlimit"), { label: "1,548–2,064", partial: true, estimated: false });
});

test("发布血量匹配已审核证据，怪物身份和区域不能重复", () => {
  const monsters = getHunterMonsters();
  assert.equal(new Set(monsters.map(m => m.monster_id)).size, monsters.length);
  let checked = 0;
  for (const monster of monsters) {
    assert.equal(new Set(monster.appearances.map(r => `${r.map}/${r.area}`)).size, monster.appearances.length);
    if (monster.image) assert.ok(fs.existsSync(path.join(process.cwd(), "public", monster.image)));
    const source = evidence.monsters.find(m => m.monster_id === monster.monster_id);
    assert.ok(source);
    for (const row of monster.appearances) {
      for (const [key, health] of Object.entries(row.health)) {
        const difficulty = key as BossDifficulty;
        const record: HealthRecord | undefined = source.records.find(r => r.map === row.map && r.difficulty === difficulty && r.area === row.area);
        assert.ok(record, `${monster.title}/${row.area}/${difficulty} 缺证据`);
        assert.equal(row.source_plans[difficulty], record.plan_id);
        assert.equal(!!row.estimated?.includes(difficulty), "estimated" in record && record.estimated === true);
        if ("estimated" in record && record.estimated) {
          assert.equal(record.plan_health, 1);
          assert.match(record.spawn_source, new RegExp(`NPCAttributeID ${monster.monster_id}$`));
          assert.ok(!("source" in record));
        }
        const base: number | null = ("base_health" in record ? record.base_health : undefined) ?? source.base_health;
        assert.ok(base !== null);
        assert.equal(health, Math.round(base * record.plan_health * record.max_health));
        checked++;
      }
    }
  }
  assert.equal(checked, evidence.monsters.reduce((count, m) => count + m.records.length, 0));
});

test("缺少出场证据不产生血量或缺血量记录，推算只对应实际存在的难度", () => {
  for (const monster of getHunterMonsters()) {
    for (const row of monster.appearances) {
      assert.deepEqual(Object.keys(row.health), Object.keys(row.source_plans));
      for (const difficulty of row.estimated ?? []) {
        assert.ok(row.health[difficulty]);
        assert.ok(layout.some(l => l.map === row.map && l.difficulty === difficulty && !l.historical && l.areas.includes(row.area)));
      }
    }
  }
  assert.ok(!evidence.gaps.some(gap => "kind" in gap && gap.kind === "missing-health"));
  const nurse = getHunterMonsters().find(monster => monster.monster_id === 18107041);
  assert.deepEqual(nurse?.appearances.filter(row => row.map === "黑暗复活节").map(row => row.area), ["巴黎2区", "凯旋门"]);
});

test("地图提示与脚本确认的怪物不会因缺少血量计划而漏收", () => {
  const monsters = getHunterMonsters();
  const bomber = monsters.find(m => m.monster_id === 18102031);
  const special = monsters.find(m => m.monster_id === 18104032);
  assert.ok(bomber);
  assert.ok(special);
  const metropolis = bomber.appearances.filter(r => r.map === "大都会");
  assert.deepEqual(metropolis, [{ map: "大都会", area: "区域待核实", health: {}, source_plans: {} }]);
  assert.deepEqual(special.appearances, [{ map: "大都会", area: "下水道", health: {}, source_plans: {} }]);
  assert.equal(summarizeMonsterHealth(metropolis, "overlimit").label, "待核实");
});

test("十二张地图全覆盖，同一身份跨地图复用且不借用别图血量", () => {
  const monsters = getHunterMonsters();
  assert.equal(monsters.length, 203);
  const records = evidence.monsters.flatMap(m => m.records);
  assert.equal(records.filter(r => !("estimated" in r)).length, 1642);
  assert.equal(records.filter(r => "estimated" in r && r.estimated).length, 133);
  for (const id of [14306051, 14503051]) {
    assert.equal(monsters.find(row => row.monster_id === id)?.kind, "elite");
    assert.equal(evidence.monsters.find(row => row.monster_id === id)?.monster_type, 6);
  }
  assert.deepEqual(new Set(monsters.flatMap(m => m.appearances.map(r => r.map))), new Set(layout.map(row => row.map)));
  assert.deepEqual(new Set(layout.map(row => row.map)), new Set(LC_MAPS.map(row => row.name)));
  const bomber = monsters.filter(m => m.monster_id === 18102031);
  assert.equal(bomber.length, 1);
  assert.ok(bomber[0].appearances.some(r => r.map === "冰点源起" && r.health.heroic !== undefined));
  assert.ok(bomber[0].appearances.filter(r => r.map === "大都会").every(r => r.health.heroic === undefined));
  for (const m of monsters) for (const row of m.appearances) {
    assert.ok(evidence.monsters.find(s => s.monster_id === m.monster_id)?.appearances.some(a => a.map === row.map && a.area === row.area));
    for (const difficulty of Object.keys(row.health)) assert.ok(evidence.entrances.some(e => e.map === row.map && e.difficulty === difficulty));
  }
  assert.ok(evidence.exclusions.some(e => e.monster_id === 14303071 && e.reason.includes("缺行")));
});

test("历史血量按入口、身份、区域和计划核对，不进入重名现役地图", () => {
  const records = evidence.monsters.flatMap(monster => monster.records.flatMap(record =>
    "source" in record ? [{ ...record, monster_id: monster.monster_id }] : []));
  assert.equal(records.length, history.records.length);
  for (const { entrance_id, ...expected } of history.records) {
    const entrance = evidence.entrances.find(row => row.id === entrance_id);
    assert(entrance?.historical && entrance.map === expected.map && entrance.difficulty === expected.difficulty);
    assert(records.some(row => row.source === history.source && row.monster_id === expected.monster_id
      && row.map === expected.map && row.area === expected.area && row.difficulty === expected.difficulty
      && row.plan_id === expected.plan_id && row.health === expected.health));
  }
  assert(layout.filter(row => row.map === "大都会").every(row => row.historical));
  assert(layout.filter(row => row.map === "大都会x灵笼").every(row => !row.historical));
});
