import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import lock from "@/data/summon-damage-lock.json";
import { formatNumModifierValue } from "./num-modifier";
import { TIME_HUNT_MAPS as maps, TIME_HUNT_ROTATION, TIME_HUNT_SKILLS as skills, TIME_HUNT_TREASURES as treasures } from "./time-hunt";

test("时空追猎仅收录轮换的常规支援，冷却、价格和一级 PVE 效果独立于生存战", () => {
  assert.deepEqual(TIME_HUNT_ROTATION, { weeks: 2, skillCount: 9 });
  assert.deepEqual(skills.map(s => s.id), [
    100200, 100202, 100201, 100300, 100301, 100302, 100400, 100401, 100402, 100500, 100501, 100502,
  ]);
  for (const skill of skills) {
    assert.ok(fs.existsSync(path.join("public", skill.icon)), skill.name);
    assert.ok(skill.cooldown > 0 && skill.prices.every(n => n > 0));
    assert.doesNotMatch(skill.effect, /undefined|NaN|[{}]/);
    assert.ok(treasures.some(t => t.skillIds.includes(skill.id)));
  }
  assert.match(skills[0].effect, /12 秒.*10 米.*10%/);
  assert.deepEqual(skills[0].prices, [2000, 3500, 5500, 8000]);
  assert.match(skills[5].effect, /14000%/);
  assert.match(skills[11].effect, /2\.5 秒.*15 点/);
});

test("三种炮塔与召唤物的伤害锁一致，链接定位到对应炮台", () => {
  for (const [index, id] of ["judicator-shell", "destroyer-laser", "incinerator-tick"].entries()) {
    const skill = skills.find(s => s.id === 100400 + index)!;
    const row = lock.entries.find(entry => entry.id === id)!.rows[0];
    assert.ok(skill.summonHref?.includes("section=" + id.split("-")[0] + "-turret"));
    assert.equal(skill.effect.match(/[\d.]+%/)?.[0], formatNumModifierValue(row.coefficient, "percent"));
  }
});

test("宝藏按同一被动合并，品质、被动等级、技能分类和双属性不串行", () => {
  assert.equal(treasures.length, 29);
  const ids = treasures.flatMap(t => t.tiers.map(tier => tier.id));
  assert.equal(ids.length, 55);
  assert.equal(new Set(ids).size, 55);
  assert.ok(!ids.some(id => id >= 2002 && id <= 2007));
  for (const t of treasures) {
    assert.equal(t.tiers[0].id, t.id);
    if (t.tiers.length > 1) assert.deepEqual(t.tiers.map(row => row.quality), [1, 2, 3]);
    for (const row of t.tiers) assert.doesNotMatch(row.effect, /NaN|undefined|[{}]/);
    assert.ok(t.group === "角色" || t.skillIds.length);
  }
  const get = (id: number) => treasures.find(t => t.id === id)!;
  assert.deepEqual(get(2026).skillIds, [100200, 100202, 100201]);
  assert.deepEqual(get(2046).skillIds, [100500, 100501]);
  assert.equal(get(2029).tiers[0].quality, 1);
  assert.doesNotMatch(get(2029).tiers[0].effect, /%/);
  assert.deepEqual(get(2031).tiers.map(row => row.limit), [7, 3, 2]);
  assert.match(get(2031).tiers[1].effect, /暴击率 \+35%.*暴击伤害 \+25%/);
  assert.match(get(2051).tiers[0].effect, /\+30%.*12 秒.*5 层/);
  assert.match(get(2054).tiers[0].effect, /8 米.*100 点.*30 秒/);
  assert.match(get(2059).tiers[0].effect, /10000.*80%/);
});

test("三张轮换地图按开放难度连接任务、推荐支援和掉落物详情", () => {
  assert.deepEqual(maps.map(m => m.id), [323, 321, 322]);
  for (const map of maps) {
    assert.ok(map.image && fs.existsSync(path.join("public", map.image)), map.name);
    assert.deepEqual(map.players, [1, 4]);
    assert.deepEqual(map.difficulties.map(d => d.name), ["普通", "困难", "英雄", "炼狱", "折磨"]);
    assert.deepEqual(map.difficulties[0].affixes, ["重甲", "强化"]);
    assert.ok(map.difficulties[4].affixes.includes("狂暴"));
    const recommended = map.tasks.flatMap(task => task.recommended);
    assert.equal(recommended.length, 3);
    for (const id of recommended) assert.ok(skills.some(s => s.id === id));
    assert.equal(new Set(map.tasks.map(task => task.name)).size, map.tasks.length);
    assert.ok(map.items.length && map.items.every(item => /^\/drops\?item=\d+$/.test(item.href)));
    assert.equal(new Set(map.items.map(item => item.href)).size, map.items.length);
  }
});
