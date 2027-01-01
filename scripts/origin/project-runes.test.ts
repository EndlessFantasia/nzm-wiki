import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import catalog from "../../data/origin/runes.json";
import highlightedDescriptions from "../../data/origin/rune-descriptions.json";
import { resolveRuneDescription } from "./project-runes";

test("published runes have unique IDs, valid tag references and icons", () => {
  const tags = new Set(catalog.tags.map(tag => tag.id));
  assert.equal(new Set(catalog.runes.map(rune => rune.id)).size, catalog.runes.length);
  for (const rune of catalog.runes) {
    assert.ok(rune.tagIds.every(id => tags.has(id)), rune.id);
    assert.ok(fs.existsSync(path.join(process.cwd(), "public", rune.icon)), rune.id);
  }
});

test("highlighting preserves the supplied source text", () => {
  assert.equal(resolveRuneDescription("example", "增加26%。", "增加**26%**。"), "增加**26%**。");
  assert.throws(() => resolveRuneDescription("example", "增加26%。", "增加**25%**。"), /must preserve/);
});

test("Numerical conflict reviews reject changed source text and unreviewed display values", () => {
  const source = "受到致命伤害时免疫死亡4秒，期间攻击力+300%（CD120秒）。";
  const highlighted = highlightedDescriptions["1378042250"];
  assert.match(resolveRuneDescription("1378042250", source, highlighted), /攻击力\*\*\+200%\*\*/);
  assert.throws(() => resolveRuneDescription("1378042250", source + "已更新", highlighted), /review is stale/);
  assert.throws(() => resolveRuneDescription("1378042250", source,
    highlighted.replace("{{num:attack|percent}}", "300%")), /must preserve/);
});
