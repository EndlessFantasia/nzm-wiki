import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";
import drops from "../../data/collections/drops.json";
import skins from "../../data/collections/trap-skins.json";

function skin(id: string) {
  const entry = skins.find(row => row.id === id);
  assert(entry, id);
  return entry;
}

test("each 406 item links to exactly one MDX trap and a verified 403 base", () => {
  assert(skins.length > 0);
  assert.equal(new Set(skins.map(row => row.id)).size, skins.length);
  const byBase = new Map<string, string>();
  const bySlug = new Map<string, string>();
  for (const row of skins) {
    assert.match(row.id, /^40601\d{6}$/);
    assert.match(row.trapItemId, /^40305080\d{3}$/);
    assert(!("links" in row));
    assert(!/占位|绑定|测试|[\u200b\ufeff]/.test(row.name));
    assert(row.name.trim() && row.description.trim());
    assert.match(row.rarity, /^(普通|稀有|史诗|传说|超凡|至臻)$/);
    for (const list of [row.tags, row.access]) {
      assert(list.length && list.every(value => value.trim() && !value.includes("\u200b")));
      assert.equal(new Set(list).size, list.length);
    }
    assert(existsSync(`data/traps/${row.trap}.mdx`), row.trap);
    assert.equal(row.baseImage, `/webp/icons/traps/${row.trap}.webp`);
    assert(existsSync("public" + row.baseImage));
    assert.equal(byBase.get(row.trapItemId) ?? row.trap, row.trap);
    assert.equal(bySlug.get(row.trap) ?? row.trapItemId, row.trapItemId);
    byBase.set(row.trapItemId, row.trap);
    bySlug.set(row.trap, row.trapItemId);
  }
});

test("tags[0] is the official series and tags.slice(1) contains only collaborations", () => {
  for (const { id, name, tags } of skins) {
    assert(name.endsWith("-" + tags[0]), id);
    for (const label of tags.slice(1)) assert.match(label, /联动$/, id);
  }
  assert.deepEqual(skin("40601000043").tags, ["深空探索"]);
  assert.deepEqual(skin("40601000036").tags, ["离子密藏", "无主之地联动"]);
  assert.deepEqual(skin("40601000047").tags, ["共赴晖光", "战双联动"]);
  assert.deepEqual(skin("40601000066").tags, ["腥荭余烬", "灵笼联动"]);
});

test("use permanent selectable items and the season shop", () => {
  assert.equal(skin("40601000001").trap, "减速");
  assert.equal(skin("40601000002").trap, "地刺");
  assert.equal(skin("40601000013").trap, "火墙");
  assert.equal(skin("40601000045").trap, "电击");
  assert.equal(skin("40601000045").trapItemId, "40305080019");
  for (const id of ["40601000054", "40601000055"]) {
    assert.deepEqual(skin(id).access, ["在【S4赛季结算商店】可购买"]);
  }
  for (const id of ["40601009001", "40601000026", "40601000035", "40601000059", "40602000001"]) {
    assert(!skins.some(row => row.id === id), id);
  }
});

async function pixels(image: string) {
  const data = await sharp("public" + image).ensureAlpha().raw().toBuffer();
  return createHash("sha256").update(data).digest("hex");
}

test("all map reward skins match by item ID, trap, acquisition and pixels", async () => {
  const expected = new Map([
    ["40601000031", ["防空导弹", "40305080042"]],
    ["40601000043", ["狂风", "40305080028"]],
    ["40601000044", ["歼灭者", "40305080023"]],
    ["40601000058", ["修理站", "40305080038"]],
  ]);
  const rewards = drops.filter(row => row.category === "陷阱涂装");
  for (const [id, pair] of expected) {
    assert(rewards.some(row => row.id === id));
    assert.deepEqual([skin(id).trap, skin(id).trapItemId], pair);
  }
  for (const reward of rewards) {
    const row = skin(reward.id);
    assert.equal(row.name, reward.name);
    assert.equal(row.rarity, reward.rarity);
    assert.deepEqual(row.access, reward.access);
    assert.equal(await pixels(row.image), await pixels(reward.image));
  }
  const base = drops.find(row => row.id === skin("40601000044").trapItemId);
  assert.equal(base?.category, "陷阱");
  assert.equal(base.name, "歼灭者");
});

test("trap icons are distinct transparent WebPs with no orphan files", async () => {
  const directory = "/webp/collections/trap-skins";
  assert.deepEqual(readdirSync("public" + directory).sort(), skins.map(row => row.id + ".webp").sort());
  const images = new Set<string>();
  for (const row of skins) {
    assert.equal(row.image, directory + "/" + row.id + ".webp");
    const { format, width, height, hasAlpha } = await sharp("public" + row.image).metadata();
    assert.deepEqual([format, width, height, hasAlpha], ["webp", 512, 512, true]);
    const hash = await pixels(row.image);
    assert(!images.has(hash), row.id);
    images.add(hash);
  }
});
