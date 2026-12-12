import assert from "node:assert/strict";
import test from "node:test";
import { normalizeQuery, prepareSearchIndex, searchHint, searchIndex } from "./search";

const index = prepareSearchIndex([
  { title: "腐蚀补给", path: "/perk", category: "特性", keywords: ["幽冥毒皇", "蓝色"], pinyin: ["ymdh"] },
  { title: "幸运毒皇", path: "/lucky", category: "特性", keywords: ["幽冥毒皇"], pinyin: ["xydh"] },
  { title: "幽冥毒皇", path: "/weapon", category: "武器", keywords: ["多模式"], pinyin: ["ymdh", "youmingduhuang"] },
  { title: "幸运毒皇", path: "/buff?id=42#effect", category: "状态效果", keywords: ["YMDHActiveSkill"], pinyin: [] },
  { title: "暗夜之殇", path: "/night", category: "武器", keywords: ["火焰", "手枪"], pinyin: ["ayzs"] },
  { title: "火焰飞弹", path: "/fire", category: "特性", keywords: ["火焰"], pinyin: [] },
]);

function paths(query: string) {
  return searchIndex(index, query).map((item) => item.path);
}

test("全局排序按相关度交错展示分类，同名状态效果保留独立深链", () => {
  assert.deepEqual(paths("毒皇"), ["/weapon", "/lucky", "/buff?id=42#effect", "/perk"]);
  assert.deepEqual(paths("幸运毒皇"), ["/lucky", "/buff?id=42#effect"]);
  assert.equal(paths("幽冥毒皇")[0], "/weapon");
});

test("多词同时命中，可跨标题、关键词、拼音匹配，忽略大小写和多余空白", () => {
  assert.equal(normalizeQuery("  火焰　 手枪 "), "火焰 手枪");
  assert.deepEqual(paths("  手枪　 火焰  "), ["/night"]);
  assert.deepEqual(paths("ayZS 火焰"), ["/night"]);
  assert.deepEqual(paths("毒皇 多模式"), ["/weapon"]);
  assert.deepEqual(paths("火焰 多模式"), []);
  assert.deepEqual(paths("   "), []);
});

test("拼音完整命中优先于内部标识前缀，兼容拼音片段", () => {
  assert.equal(paths("YMDH")[0], "/weapon");
  assert.equal(paths("duhuang")[0], "/weapon");
  assert.deepEqual(paths("xydh"), ["/lucky"]);
});

test("组合搜索可指定分类，插件与特性共用同一分类", () => {
  assert.deepEqual(paths("插件 毒皇"), ["/lucky", "/perk"]);
  assert.deepEqual(paths("毒皇 特性"), paths("插件 毒皇"));
  assert.deepEqual(paths("Buff 毒皇"), ["/buff?id=42#effect"]);
  assert.deepEqual(paths("武器 火焰"), ["/night"]);
});

test("结果提示展示匹配词，同类同名条目优先用差异关键词区分", () => {
  const [night] = searchIndex(index, "火焰 手枪");
  assert.equal(searchHint(night, ["手枪", "火焰"]), "火焰 · 手枪");
  const duplicates = prepareSearchIndex(["蓝色", "紫色"].map((color, i) => ({
    category: "原点强化", title: "暴击碎片", path: "/" + i,
    keywords: [String(i), "强化", color], pinyin: [],
  })));
  const hints = searchIndex(duplicates, "暴击").map((item) => searchHint(item, ["暴击"]));
  assert.deepEqual(hints, ["蓝色", "紫色"]);
});
