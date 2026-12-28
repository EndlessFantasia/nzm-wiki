import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";
import entries from "../../data/collections/characters.json";

test("each appearance has a unique item ID and each character one original", () => {
  assert(entries.length > 0);
  assert.equal(new Set(entries.map(row => row.id)).size, entries.length);
  assert.equal(new Set(entries.map(row => row.name)).size, entries.length);
  for (const row of entries) {
    assert.match(row.id, /^\d+$/);
    assert.equal(typeof row.original, "boolean");
    for (const value of [row.character, row.name, row.rarity, row.description, row.story]) {
      assert(value.trim(), row.id);
    }
    assert(row.access.length > 0);
    for (const list of [row.access, row.tags]) {
      assert(Array.isArray(list) && list.every(value => value.trim()));
      assert.equal(new Set(list).size, list.length);
    }
  }
  for (const name of new Set(entries.map(row => row.character))) {
    assert.equal(entries.filter(row => row.character === name && row.original).length, 1, name);
  }
});

test("switchable forms stay with their owners and collaboration names stay intact", () => {
  for (const [id, owner] of [["10002010044", "10002000044"], ["10001010048", "10001000048"]]) {
    const form = entries.find(row => row.id === id);
    const base = entries.find(row => row.id === owner);
    assert(form && base && !form.original && base.original);
    assert.equal(form.character, base.character);
    assert.notEqual(form.image, base.image);
  }
  const bai = entries.find(row => row.id === "10002000057");
  assert.equal(bai?.character, "白月魁");
  assert.equal(bai.name, "T0·白月魁");
});

test("all portraits are distinct transparent WebPs with no orphan files", async () => {
  const directory = "/webp/collections/characters";
  const files = readdirSync("public" + directory);
  assert.deepEqual(files.sort(), entries.map(row => row.id + ".webp").sort());
  const seen = new Set<string>();
  for (const { id, image } of entries) {
    assert.equal(image, `${directory}/${id}.webp`);
    const portrait = sharp("public" + image);
    const { format, width, height, hasAlpha } = await portrait.metadata();
    assert.deepEqual([format, width, height, hasAlpha], ["webp", 604, 944, true]);
    const alpha = (await portrait.stats()).channels[3];
    assert.equal(alpha.min, 0);
    assert.equal(alpha.max, 255);
    const sample = (await portrait.resize(16, 24).raw().toBuffer()).toString("base64");
    assert(!seen.has(sample), id);
    seen.add(sample);
  }
});
