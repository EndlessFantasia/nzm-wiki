import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import matter from "gray-matter";
import {
  ALL_SPEEDRUN_CARDS,
  HUNTING_SPEEDRUN_CARDS,
  HUNTING_SPEEDRUN_SEASON,
  HUNTING_SPEEDRUN_TACTICAL_PROPS,
  PAST_SPEEDRUN_CARDS,
  speedrunLegacyHash,
} from "./hunting-speedrun";

const EXPECTED_CARD_IDS = [
  10044, 10042, 10039, 10038, 10037, 10035, 10034, 10032, 10031, 10030,
  10029, 10028, 10027, 10026, 10025, 10024, 10023, 10021, 10020, 10004,
  10003, 10002, 10001, 10047, 10046, 10041, 10033, 10022, 10015, 10014,
  10013, 10008, 10007, 10006, 10040, 10051, 10050, 10049,
];

const EXPECTED_PROP_NAMES = [
  "禁用复活币",
  "单人护盾",
  "团队护盾",
  "对方减速",
  "凌空泼墨",
  "时空闪电",
  "意念干扰",
  "时空导弹",
  "闪光弹",
  "禁用武器技能",
];

test("猎场竞速按赛段区分 38 张当期卡和 3 张往期卡，保留详情与卡面", () => {
  assert.deepEqual(
    HUNTING_SPEEDRUN_CARDS.map((card) => card.cardId),
    EXPECTED_CARD_IDS,
  );
  assert.equal(new Set(EXPECTED_CARD_IDS).size, HUNTING_SPEEDRUN_CARDS.length);

  assert.deepEqual(PAST_SPEEDRUN_CARDS.map(card => card.cardId), [10048, 10045, 10043]);
  assert.equal(ALL_SPEEDRUN_CARDS.length, 41);
  const { cardWeights, handSize } = HUNTING_SPEEDRUN_SEASON;
  assert.equal(handSize, 8);
  assert.deepEqual(cardWeights, Object.fromEntries(EXPECTED_CARD_IDS.map(id => [id, id === 10027 ? 1 : 2])));
  for (const card of ALL_SPEEDRUN_CARDS) {
    const { data } = matter.read(path.join(process.cwd(), "data", "cards", `${card.slug}.mdx`));
    for (const key of ["title", "type", "icon", "effect"] as const) assert.equal(data[key], card[key], card.slug);
    assert.equal(
      fs.existsSync(path.join(process.cwd(), "public", card.icon.replace(/^\//, ""))),
      true,
      `${card.title} 缺少卡面`,
    );
  }
});

test("攻略旧标题编号能直达原卡片、道具以及往期条目", () => {
  for (const [source, target] of [
    ["#heading-0", "#cards"], ["#heading-1", "#card-strength-swap"], ["#heading-24", "#card-brother-combo"],
    ["#heading-38", "#card-exchange-burster"], ["#heading-39", "#props"], ["#heading-40", "#prop-1"],
    ["#heading-49", "#prop-10"], ["#" + encodeURIComponent("战术道具"), "#props"], ["#%bad", "#%bad"],
  ]) assert.equal(speedrunLegacyHash(source), target);
});

test("竞速地图分别按道具 ID 对齐三种权重，八段位有图标与对应小段", () => {
  const { maps, ranks } = HUNTING_SPEEDRUN_SEASON;
  assert.deepEqual(maps.map(map => map.name), ["丛林魅影", "冰点源起", "禁魔岛", "朔望计划"]);
  for (const map of maps) {
    assert.equal(map.threshold, 0.3);
    for (const weights of [map.normal, map.leading, map.behind]) {
      assert.equal(weights.length, HUNTING_SPEEDRUN_TACTICAL_PROPS.length);
      assert.ok(weights.every(n => Number.isFinite(n) && n > 0));
    }
  }
  assert.equal(maps[0].behind[7], 1);
  assert.equal(maps[2].behind[7], 3);
  assert.deepEqual(ranks.map(r => r.points), [100, 100, 150, 250, 400, 500, 500, -1]);
  assert.equal(ranks.reduce((total, r) => total + (r.divisions.length || 1), 0), 32);
  for (const rank of ranks) assert.ok(fs.existsSync(path.join("public", rank.icon)), rank.name);
});

test("猎场竞速收录 IsDisplay = 1 的 10 项战术道具", () => {
  assert.deepEqual(
    HUNTING_SPEEDRUN_TACTICAL_PROPS.map((prop) => prop.id),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  );
  assert.deepEqual(
    HUNTING_SPEEDRUN_TACTICAL_PROPS.map((prop) => prop.name),
    EXPECTED_PROP_NAMES,
  );

  for (const prop of HUNTING_SPEEDRUN_TACTICAL_PROPS) {
    assert.equal(path.extname(prop.icon), ".webp");
    assert.equal(
      fs.existsSync(path.join(process.cwd(), "public", prop.icon.replace(/^\//, ""))),
      true,
      `${prop.name} 缺少图标`,
    );
  }
});
