import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { getCollections } from "../../lib/collection-data";
import { prepareSearchIndex, searchIndex } from "../../lib/search";
import { generateSearchIndex, type SearchItem } from "../generate-search-index";

test("全站搜索按塔防入口、科技节点、摆放位置和对比用途直达对应页面", async (t) => {
  const collections = await getCollections();
  let items: SearchItem[] = [];
  t.mock.method(fs, "writeFileSync", (file: fs.PathOrFileDescriptor, data: string | NodeJS.ArrayBufferView) => {
    assert.equal(file, path.resolve("public/search-index.json"));
    items = JSON.parse(String(data));
  });
  generateSearchIndex([], collections);
  const index = prepareSearchIndex(items);
  const paths = (query: string, category: string) => searchIndex(index, query)
    .filter(item => item.category === category).map(item => item.path).sort();

  assert.deepEqual(paths("塔防图鉴", "塔防图鉴"), ["/tower-defense"]);
  assert.deepEqual(paths("陷阱图鉴", "陷阱"), ["/traps"]);
  assert.deepEqual(paths("地刺锐化", "工具"), ["/tower-defense/tech"]);
  assert.deepEqual(paths("塔防 DPS", "工具"), ["/tower-defense/compare"]);
  assert.equal(searchIndex(index, "塔防 DPS")[0]?.path, "/tower-defense/compare");
  assert.equal(searchIndex(index, "挑战科技")[0]?.path, "/tower-defense/tech");
  assert.deepEqual(paths("墙壁 天网", "陷阱"), ["/traps/天网"]);
  assert.deepEqual(paths("天花板 死亡光线", "陷阱"), ["/traps/死亡光线"]);
  assert.equal(items.filter(item => item.category === "陷阱" && item.path.startsWith("/traps/")).length, 29);
});
