import assert from "node:assert/strict";
import test from "node:test";
import { trapProjection, trapProjections } from "./trap-projection";

test("普通塔防身份、生成预设、角色和等级键一一对应", () => {
  const rows = Object.values(trapProjections);
  assert.deepEqual(Object.keys(trapProjections).map(Number), Array.from({ length: 29 }, (_, i) => i + 1));
  assert.equal(new Set(rows.map(r => r.slug)).size, rows.length);
  for (const key of ["param", "preset", "actor", "towerKey"] as const) {
    assert.equal(new Set(rows.map(r => r.source[key])).size, rows.length);
  }
  for (const { source } of rows) {
    assert.match(source.param, /^TD_/);
    assert.match(source.towerKey, /^TD_/);
    assert.doesNotMatch(JSON.stringify(source), /JTD|JoyTowerDefense|\.xlsx|refs[\\/]|[A-Z]:\\/i);
  }
  const ray = trapProjections[29];
  assert.equal(ray.source.npc, 17737031);
  assert.equal(ray.source.actor, "BP_AIChar_17735031_DeathRay");
  assert.equal(ray.source.settlements[0].row, "1773703101_1");
  assert.deepEqual(rows.filter(r => r.source.levelConflict).map(r => r.slug), ["战防炮"]);
  assert.deepEqual(trapProjections[21].source.levelConflict, { level: 4, row: 401, embedded: 402 });
});

test("直伤、灼烧、毒伤和导弹分别从等级攻击力与结算行复核", () => {
  for (const row of Object.values(trapProjections)) {
    if (!("damage" in row.model)) continue;
    const power = [...row.power];
    power[3]++;
    assert.throws(() => trapProjection.parse({ ...row, power }), /伤害结算/);
    const broken = structuredClone(row);
    broken.source.settlements = [];
    assert.throws(() => trapProjection.parse(broken), /伤害结算/);
  }
  for (const tower of [3, 19, 21, 26]) {
    const row = structuredClone(trapProjections[tower]);
    row.source.settlements[1].base++;
    assert.throws(() => trapProjection.parse(row), /伤害结算/);
  }
});

test("不接受残缺的动画、曲线、周期或等级向量", () => {
  const spike = trapProjections[2];
  const ray = trapProjections[29];
  assert.throws(() => trapProjection.parse({ ...spike, model: { ...spike.model, notify: 2 } }), /攻击动画/);
  assert.throws(() => trapProjection.parse({ ...spike, model: { ...spike.model, interval: [1, 2, 3, null] } }));
  assert.throws(() => trapProjection.parse({ ...spike, hp: [10, 20] }));
  assert.throws(() => trapProjection.parse({ ...ray, model: { ...ray.model, curve: [[0, 1], [0, 2]] } }), /曲线/);
  assert.throws(() => trapProjection.parse({ ...ray, model: { ...ray.model, interval: 0.5 } }));
});
