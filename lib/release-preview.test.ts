import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { formatPreviewBalance, formatPreviewDelta, getReleasePreview } from "./release-preview";
import { getResolvedWeaponBySlugSync } from "./weapons";
import { getPerkByItemId } from "./perks";
import { getResolvedFieldValue } from "./weapon-consumers";
import { getWeaponExclusivePerks } from "./weapon-perks";
import { getPerkPreviewCatalog } from "./perk-preview";
import { getPerkModifierResolver, NUM_MODIFIER_RESOLVER } from "./num-modifier-data";
import { getProviderRelationsForSource, resolveMultiplierSourceHref } from "./multiplier-data";
import registry from "../data/modifier-providers.json";

test("S4.5 changes are isolated from current values and retain exact selected damage sources", () => {
  assert.ok(getPerkByItemId("20703040540")?.description?.includes("70%"));
  assert.ok(getPerkByItemId("20703040540", "preview")?.description?.includes("100%"));
  assert.ok(getPerkByItemId("20703040551", "preview")?.description?.includes("300%"));
  assert.ok(getPerkByItemId("20703040537", "preview")?.description?.includes("130%"));
  assert.equal(getPerkByItemId("20703040537", "preview")!.skillVariants![0].skill.parameters.duration, 20);
  assert.equal(getPerkByItemId("20703040537")!.skillVariants![0].skill.parameters.duration, 12);
  assert.ok(getPerkByItemId("20703040545")?.description?.includes("40%"));
  assert.ok(getPerkByItemId("20703040545", "preview")?.description?.includes("70%"));
  assert.equal(getPerkByItemId("20703040780"), undefined);
  for (const mode of ["lc", "td"] as const) {
    const weapon = getResolvedWeaponBySlugSync("四维势", mode)!;
    assert.equal(getResolvedFieldValue(weapon.damageSources[0].damage.base), 0.122);
    assert.equal(weapon.damageSources.find(source => source.id === "light-dark-strike")?.raw.numerical?.id, 120199495);
    assert.equal(weapon.damageSources.length, 15);
    for (const [index, id] of ["light-dark-strike", "light-dark-splash"].entries()) {
      const source = weapon.damageSources.find(entry => entry.id === id)!;
      assert.equal(getResolvedFieldValue(source.damage.base), (mode === "lc" ? [0.65, 0.5] : [0.55, 0.4])[index]);
    }
  }
  const weapons = getReleasePreview()!.weapons;
  assert.deepEqual(weapons.map(weapon => weapon.name), ["四维势"]);
  for (const { name } of weapons) {
    assert.ok(fs.existsSync(`public/icons/weapons/normal/${name}.png`));
    assert.ok(fs.existsSync(`public/webp/icons/weapons/normal/${name}.webp`));
  }
  const perks = getPerkPreviewCatalog()!.entries.map(entry => entry.perk);
  assert.equal(getWeaponExclusivePerks(perks, "四维势").online.length, 0);
  assert.equal(getWeaponExclusivePerks(perks, "四维势", "preview").online.length, 2);
  const variant = getPerkByItemId("20703040781", "preview")!.skillVariants![0];
  assert.equal(variant.reference.operation, "modify");
  assert.equal(variant.skill.gameSkillId, 5004900);
  assert.equal(variant.skill.parameters.duration, 15);
  assert.equal(variant.skill.parameters.cooldown, 30);
});

test("rift focus includes closed references, level-specific parameters and both passive sets", () => {
  const { tree, passives } = getReleasePreview()!.talent;
  assert.equal(tree.nodes.filter(node => node.isRoot).length, 1);
  const ids = new Set(tree.nodes.map(node => node.id));
  assert.equal(ids.size, tree.nodes.length);
  for (const node of tree.nodes) {
    assert.ok(node.prerequisites.every(id => ids.has(id)), node.id);
    assert.equal(node.descriptions.length, node.maxLevel);
    assert.ok(fs.existsSync(`public${node.icon}`));
    assert.ok(node.descriptions.every(text => !/\{GP|暂无|占位符/.test(text)));
  }
  const precision = tree.nodes.find(node => node.name === "精准锁定")!;
  assert.match(precision.descriptions[0], /13.5秒/);
  assert.match(precision.descriptions.at(-1)!, /5.5秒/);
  for (const energy of ["light", "dark"]) {
    assert.equal(passives.filter(passive => passive.energy === energy).length, 6);
    assert.equal(passives.filter(passive => passive.energy === energy && passive.isDefault).length, 1);
  }
});

test("balance history preserves interim changes, missing stages and zero values", () => {
  const { balance } = getReleasePreview()!;
  const stages = (target: string, label: string, mode?: string) => {
    const row = balance.find(change => change.target === target && change.label === label && (!mode || change.mode === mode));
    assert.ok(row, `${target} · ${label}`);
    return [row.before, row.initial, row.after].map(value => formatPreviewBalance(value, row.format));
  };
  assert.deepEqual(stages("纯白之光", "弱点伤害增加"), ["70%", "150%", "100%"]);
  assert.deepEqual(stages("层流冷焰", "冷焰飞弹·攻击力系数"), ["20%", "50%", "20%"]);
  assert.deepEqual(stages("光暗死神", "光能量加成持续时间"), ["15 秒", "10 秒", "15 秒"]);
  assert.deepEqual(stages("光暗雷击", "主目标·攻击力系数", "猎场"), ["—", "90%", "65%"]);
  assert.deepEqual(stages("光暗雷击", "主目标·攻击力系数", "塔防"), ["—", "80%", "55%"]);
  assert.deepEqual(stages("极寒领域", "冰凌弹直击伤害提升"), ["—", "—", "130%"]);
  assert.deepEqual(stages("夜影之逝", "换弹结束至可开火间隔"), ["0 秒", "0.794302 秒", "0.794302 秒"]);
  assert.equal(new Set(balance.map(change => change.source)).size, balance.length);
});

test("preload deltas use the original release even when the initial preview changed direction", () => {
  const { balance } = getReleasePreview()!;
  const delta = (target: string, label?: string) => {
    const row = balance.find(change => change.target === target && (!label || change.label === label));
    assert.ok(row);
    return formatPreviewDelta(row);
  };
  assert.equal(delta("纯白之光"), "较原服 +30 个百分点");
  assert.equal(delta("层流冷焰"), "恢复原服数值");
  assert.equal(delta("光暗雷击"), "原服无此项");
  assert.equal(delta("极寒领域", "冰凌弹直击伤害提升"), "预载新增");
  assert.equal(delta("光暗死神", "光能量加成层数上限"), "较原服 -2");
  assert.equal(delta("精绝兽神"), "较原服 -0.01632 秒");
  assert.equal(delta("夜影之逝"), "较原服 +0.794302 秒");
});

test("S4.5 talent rows and providers never borrow today's same-ID values", () => {
  assert.equal(NUM_MODIFIER_RESOLVER.getRow("lc:111031069_1_0").baseValue, 0.004);
  assert.equal(getPerkModifierResolver("s4.5-preview").getRow("lc:111031069_1_0").baseValue, 0.015);
  const { tree, passives } = getReleasePreview()!.talent;
  const reviews = [...registry.providers, ...registry.exclusions].filter(row => row.source.type === "season-talent" && row.source.season === "s4.5-preview");
  assert.equal(reviews.length, tree.nodes.length + passives.length);
  const source = { type: "season-talent" as const, season: "s4.5-preview", tree: "rift-focus", nodeId: "4040301" };
  assert.ok(getProviderRelationsForSource(source).length > 0);
  assert.equal(resolveMultiplierSourceHref(source), "/guides/season-talents/s4/rift-focus?node=4040301");
});

test("unfinished preview drafts stay out of the frozen catalog and parallel detail owners are removed", () => {
  const catalog = getPerkPreviewCatalog()!;
  assert.equal(catalog.entries.filter(entry => entry.perk.previewChange === "new").length, 16);
  assert.equal(catalog.entries.filter(entry => entry.perk.previewChange === "changed").length, 5);
  assert.ok(catalog.entries.every(entry => !entry.metadata.draft && entry.perk.description));
  assert.equal(getPerkByItemId("20703040657", "preview"), undefined);
  assert.equal(fs.existsSync("data/release-preview/weapon-lock.json"), false);
  assert.equal(fs.existsSync("data/release-preview/talent.json"), false);
});
