import assert from "node:assert/strict";
import test from "node:test";
import {
  getCategoryColor,
  getCategoryLabel,
  normalizeQuery,
  prepareSearchIndex,
  searchContextLine,
  searchHint,
  searchIndex,
  splitHighlightSegments,
} from "./search";

const index = prepareSearchIndex([
  { title: "腐蚀补给", path: "/perk", category: "特性", subtitle: "专插 幽冥毒皇", keywords: ["幽冥毒皇", "蓝色"], pinyin: ["ymdh"] },
  { title: "幸运毒皇", path: "/lucky", category: "特性", subtitle: "专插 幽冥毒皇", keywords: ["幽冥毒皇"], pinyin: ["xydh"] },
  { title: "幽冥毒皇", path: "/weapon", category: "武器", subtitle: "机枪 腐蚀", keywords: ["多模式"], pinyin: ["ymdh", "youmingduhuang"] },
  { title: "幸运毒皇", path: "/buff?id=42#effect", category: "状态效果", subtitle: "玩家 Buff", keywords: ["YMDHActiveSkill"], pinyin: [] },
  { title: "暗夜之殇", path: "/night", category: "武器", subtitle: "手枪 火焰", keywords: ["火焰", "手枪"], pinyin: ["ayzs"] },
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
  assert.deepEqual(paths("Debuff 毒皇"), ["/buff?id=42#effect"]);
  assert.deepEqual(paths("武器 火焰"), ["/night"]);
});

test("结果提示展示匹配词，同类同名条目优先用副标题或差异关键词区分", () => {
  const [night] = searchIndex(index, "火焰 手枪");
  assert.equal(searchHint(night, ["手枪", "火焰"]), "火焰 · 手枪");
  const duplicates = prepareSearchIndex(["蓝色", "紫色"].map((color, i) => ({
    category: "原点强化", title: "暴击碎片", path: "/" + i,
    keywords: [String(i), "强化", color], pinyin: [],
  })));
  const hints = searchIndex(duplicates, "暴击").map((item) => searchHint(item, ["暴击"]));
  assert.deepEqual(hints, ["蓝色", "紫色"]);

  const subtitleDuplicates = prepareSearchIndex([
    { category: "特性", title: "连锁充能", path: "/a", subtitle: "2号", keywords: ["20703040166", "2号槽位", "史诗"], pinyin: [] },
    { category: "特性", title: "连锁充能", path: "/b", subtitle: "2号", keywords: ["20703040513", "2号槽位", "传说"], pinyin: [] },
  ]);
  assert.deepEqual(
    searchIndex(subtitleDuplicates, "连锁充能").map((item) => searchContextLine(item, ["连锁充能"])),
    ["2号 史诗", "2号 传说"],
  );
});

test("拼音命中关键词时展示结构化副标题，避免命中原因空白", () => {
  const results = searchIndex(index, "ymdh");
  const perk = results.find((item) => item.path === "/perk");
  assert.ok(perk);
  assert.equal(searchContextLine(perk, ["ymdh"]), "专插 幽冥毒皇");
});

test("多词高亮支持同时高亮多个词并合并重叠区间", () => {
  assert.deepEqual(
    splitHighlightSegments("暗夜之殇 · 暗夜", ["暗夜", "殇"]),
    [
      { text: "暗夜", highlight: true },
      { text: "之", highlight: false },
      { text: "殇", highlight: true },
      { text: " · ", highlight: false },
      { text: "暗夜", highlight: true },
    ],
  );
  assert.deepEqual(
    splitHighlightSegments("暴击飞弹", ["暴击", "击飞"]),
    [
      { text: "暴击飞", highlight: true },
      { text: "弹", highlight: false },
    ],
  );
});

test("分类名称与文字配色覆盖新增分类", () => {
  assert.equal(getCategoryLabel("特性"), "插件");
  assert.notEqual(getCategoryColor("超限卡片"), "text-foreground-muted");
  assert.notEqual(getCategoryColor("赛季天赋"), "text-foreground-muted");
  assert.notEqual(getCategoryColor("S4.5 更新内容"), "text-foreground-muted");
});

test("同分排序：武器 > 插件=赛季天赋=首领 > 超限/原点/生存战卡片 > 状态效果", () => {
  const tied = prepareSearchIndex([
    { title: "暴击测试", path: "/buff", category: "状态效果", keywords: [], pinyin: [] },
    { title: "暴击测试", path: "/overlimit", category: "超限卡片", keywords: [], pinyin: [] },
    { title: "暴击测试", path: "/origin", category: "原点强化", keywords: [], pinyin: [] },
    { title: "暴击测试", path: "/survival", category: "生存战图鉴", keywords: [], pinyin: [] },
    { title: "暴击甲", path: "/boss", category: "首领", keywords: [], pinyin: [] },
    { title: "暴击乙", path: "/perk", category: "特性", keywords: [], pinyin: [] },
    { title: "暴击丙", path: "/talent", category: "赛季天赋", keywords: [], pinyin: [] },
    { title: "暴击测试", path: "/weapon", category: "武器", keywords: [], pinyin: [] },
  ]);
  const res = searchIndex(tied, "暴击").map((item) => item.category);
  assert.equal(res[0], "武器");
  assert.deepEqual(res.slice(1, 4).sort(), ["特性", "赛季天赋", "首领"].sort());
  assert.deepEqual(res.slice(4, 7).sort(), ["超限卡片", "原点强化", "生存战图鉴"].sort());
  assert.equal(res[7], "状态效果");
});
