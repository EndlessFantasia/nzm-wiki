import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";
import drops from "../../data/collections/drops.json";

function item(id: string) {
  const entry = drops.find(row => row.id === id);
  assert(entry, id);
  return entry;
}

test("drops keep unique CommonItem identities and complete source tuples", () => {
  assert.equal(new Set(drops.map(row => row.id)).size, drops.length);
  for (const row of drops) {
    assert.match(row.id, /^\d+$/);
    assert.match(row.rarity, /^(普通|稀有|史诗|传说|超凡|至臻)$/);
    assert(row.name.trim() && row.category.trim() && row.description.trim(), row.id);
    assert(!/占位|测试|随机插件|经验|秘藏/.test(row.name), row.name);
    assert(row.access.length && row.access.every(path => path.trim()), row.id);
    assert.equal(new Set(row.access).size, row.access.length);
    assert(row.sources.length > 0);
    const seen = new Set<string>();
    for (const source of row.sources) {
      assert(source.map.trim() && !/测试|训练|^T\d+$/.test(source.map));
      assert.equal(typeof source.boss, "string");
      assert.equal(typeof source.difficulty, "string");
      if ("historical" in source) assert.equal(source.historical, true);
      const key = JSON.stringify([source.map, source.difficulty, source.boss]);
      assert(!seen.has(key), row.id + key);
      seen.add(key);
    }
  }
});

test("historical rewards stay separate even on items with active sources", () => {
  const jack = item("10001000052");
  assert.equal(jack.name, "帅杰克");
  assert.equal(jack.category, "角色");
  assert(jack.sources.every(s => s.map === "销金之城" && s.historical && !s.boss));
  assert.deepEqual(jack.sources.map(s => s.difficulty), ["英雄", "炼狱", "折磨", "超限"]);
  const wheelchair = item("20802020017");
  assert(wheelchair.sources.some(s => s.map === "大都会" && s.historical));
  assert(wheelchair.sources.some(s => s.map === "大都会×灵笼" && !s.historical && s.boss === "花萼兽"));
  assert(!item("20802000065").sources.some(s => s.map === "大都会"));
});

test("source queries preserve stage, difficulty and map together", () => {
  const sword = item("20113000035");
  const hard = sword.sources.filter(s => s.map === "精绝古城" && s.difficulty === "困难");
  assert.deepEqual(new Set(hard.map(s => s.boss)), new Set(["精绝主祭司", "精绝奴隶主"]));
  assert(item("20113000044").sources.every(s => s.boss === ""));
  assert(item("20113000075").sources.some(s => s.map === "银河战舰" && s.difficulty === "英雄" && s.boss === "战斗天使"));
  assert(item("20113000075").sources.some(s => s.map === "银河战舰" && s.difficulty === "挑战" && !s.boss));
  assert(item("20802020024").sources.every(s => s.map === "空间站"));
});

test("visual IDs, first clears and random collections preserve item identity", () => {
  for (const [id, map] of [["20801030039", "月海火线"], ["20801160020", "原点猎场"]]) {
    const skin = item(id);
    assert.equal(skin.category, "武器涂装");
    assert(skin.sources.every(s => s.map === map));
  }
  assert.equal(item("20101000016").category, "武器");
  assert.equal(item("20113000007").category, "武器");
  assert.equal(item("40305080023").category, "陷阱");
  assert.equal(item("20802000170").category, "武器挂饰");
  assert(item("20802000170").access.includes("首次通关奖励"));
  assert(item("40904020001").sources.every(s => s.map === "禁魔岛"));
  assert(item("20105000002").access.some(path => path.includes("随机获得")));
});

test("every drop has a matching WebP and no orphan icons", async () => {
  const directory = "/webp/collections/drops";
  assert.deepEqual(readdirSync("public" + directory).sort(), drops.map(row => row.id + ".webp").sort());
  for (const row of drops) {
    assert.equal(row.image, directory + "/" + row.id + ".webp");
    const { format, width, height } = await sharp("public" + row.image).metadata();
    assert.equal(format, "webp");
    assert(width && height);
  }
});
