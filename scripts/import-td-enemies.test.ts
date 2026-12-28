import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  createImportPlan,
  getTowerRoster,
  mapMonsterType,
  mergeFrontmatter,
  normalizeNarrative,
} from "./import-td-enemies";
import { getAllTDEnemies } from "../lib/td-enemies";

test("正式塔防入口与已发布图鉴逐身份、逐地图对应，重复导入无属性变更", {
  skip: !fs.existsSync("refs/Exports/NZM/Content/DataTables/LuaDataTable/TDMapListTable.json"),
}, async () => {
  const plan = await createImportPlan();
  assert.deepEqual(plan.blockers, []);
  const enemies = await getAllTDEnemies();
  assert.equal(enemies.length, plan.candidates.length);
  for (const candidate of plan.candidates) {
    const enemy = enemies.find(row => row.monster_id === candidate.fields.monster_id);
    assert.equal(enemy?.slug, candidate.slug);
    assert.deepEqual(enemy?.map, candidate.fields.map);
  }
  assert.deepEqual(plan.files.filter(file => file.kind !== "unchanged"), []);
});

test("塔防敌人类型映射保持现有图鉴约定", () => {
  assert.equal(mapMonsterType(3), "normal");
  assert.equal(mapMonsterType(4), "normal");
  assert.equal(mapMonsterType(5), "elite");
  assert.equal(mapMonsterType(7), "boss");
  assert.equal(mapMonsterType(6), null);
});

test("描述清理移除 Unreal 换行标签和无效 None", () => {
  assert.equal(normalizeNarrative("第一句。<br><br>第二句。"), "第一句。第二句。");
  assert.equal(normalizeNarrative("None"), "");
});

test("frontmatter 合并保留昵称、射程和其他人工字段", () => {
  const merged = mergeFrontmatter(
    {
      title: "测试",
      nickname: "别名",
      attack_range: 3,
      search_range: 5,
      custom: "manual",
    },
    {
      title: "测试",
      type: "normal",
      attack: 10,
      hp: 100,
      hitback_hp: -1,
      hardstraight_hp: -1,
      weight: 1,
      speed: 5,
      kill_money: 20,
      description: "描述",
    },
  );

  assert.equal(merged.nickname, "别名");
  assert.equal(merged.attack_range, 3);
  assert.equal(merged.search_range, 5);
  assert.equal(merged.custom, "manual");
  assert.equal(merged.speed, 5);
  assert.equal(merged.kill_money, 20);
});

test("已核实血量和基础值切换时不保留过时字段，零奖励可以显示", () => {
  const shared = { title: "天使", type: "boss", description: "", attack: 0, weight: 3 } as const;
  const base = mergeFrontmatter({ hp: 400, speed: 6, kill_money: 5 }, { ...shared, base_hp: 800 });
  assert.equal(base.hp, undefined);
  assert.equal(base.base_hp, 800);
  assert.equal(base.speed, 6);
  assert.equal(base.kill_money, undefined);
  const latest = mergeFrontmatter(base, { ...shared, hp: 380, kill_money: 0 });
  assert.equal(latest.hp, 380);
  assert.equal(latest.base_hp, undefined);
  assert.equal(latest.kill_money, 0);
});

test("塔防名单从开放地图的普通和挑战入口取并集，按身份去重并校验归属", () => {
  const map = (name: string, id: string) => ({
    Description: { LocalizedString: name }, Shield: 0, MapPriority: 1,
    DiffDungeonId: id, ChallengeDungeonId: "", FreeChallengeDungeonId: "",
  });
  const entrance = (name: string, tips: string) => ({
    map_name: { SourceString: name }, mode_type: { LocalizedString: "塔防" }, monster_tips_id: tips,
  });
  const maps = [
    { ...map("空间站", "1|2"), ChallengeDungeonId: "3", FreeChallengeDungeonId: "4" },
    map("银河战舰", "5"), map("训练场", "6"), { ...map("未开放", "7"), Shield: 1 },
  ];
  const entrances = {
    1: entrance("空间站", "a"), 2: entrance("空间站", "a"), 3: entrance("空间站", "b"),
    4: entrance("空间站", "c"), 5: entrance("银河战舰", "a"),
  };
  const tips = {
    a: { boss_ids: "31", elite_ids: "21", monster_ids: "11|12" },
    b: { boss_ids: "32", elite_ids: "", monster_ids: "11" },
    c: { boss_ids: "", elite_ids: "22", monster_ids: "" },
  };
  const roster = getTowerRoster(maps, entrances, tips);
  assert.equal(roster.size, 6);
  assert.deepEqual([...roster.get(11)!], ["空间站", "银河战舰"]);
  assert.deepEqual([...roster.get(32)!], ["空间站"]);
  assert.deepEqual([...roster.get(22)!], ["空间站"]);
  assert.throws(() => getTowerRoster([map("银河战舰", "1")], entrances, tips), /invalid tower entrance/);
  assert.throws(() => getTowerRoster(maps, entrances, {}), /missing monster tips/);
  assert.throws(() => getTowerRoster(maps, entrances, { ...tips, a: { ...tips.a, boss_ids: "None" } }), /Invalid monster id/);
});
