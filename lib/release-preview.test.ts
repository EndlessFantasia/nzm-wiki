import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { formatPreviewBalance, formatPreviewDelta, getReleasePreview } from "./release-preview";
import { getResolvedWeaponBySlugSync } from "./weapons";
import { getPerkByItemId } from "./perks";
import { getResolvedFieldValue } from "./weapon-consumers";
import { getWeaponExclusivePerks } from "./weapon-perks";
import { getPerkPreviewCatalog } from "./perk-preview";
import { NUM_MODIFIER_RESOLVER } from "./num-modifier-data";
import { getProviderRelationsForSource, resolveMultiplierSourceHref } from "./multiplier-data";
import registry from "../data/modifier-providers.json";

test("S4.5 melee weapons use the configured attack sequences in both modes", () => {
  const sequences = {
    "唐刀-阿赖耶识": [121300811, 121300812, 121300810],
    破晓链锯刀: [121300841, 121300842, 121300840],
    蚀梦: [121300911, 121300912, 121300910],
    圣诞雪镐: [121300391, 121300392, 121300390],
  };
  for (const mode of ["lc", "td"] as const) {
    for (const [slug, expected] of Object.entries(sequences)) {
      const weapon = getResolvedWeaponBySlugSync(slug, mode)!;
      const melee = weapon.damageSources.filter(source => source.section === "melee");
      assert.deepEqual(melee.map(source => source.raw.numerical?.id), expected, `${slug} ${mode}`);
    }
    assert.equal(getResolvedWeaponBySlugSync("圣诞雪镐", mode)?.title, "冬日冰镐");
  }
});

test("S4.5 formal perks and weapons use the live numerical values", () => {
  assert.ok(getPerkByItemId("20703040579")?.description?.includes("0.7"));
  assert.ok(getPerkByItemId("20703040540")?.description?.includes("100%"));
  assert.ok(getPerkByItemId("20703040551")?.description?.includes("300%"));
  assert.ok(getPerkByItemId("20703040537")?.description?.includes("130%"));
  assert.equal(getPerkByItemId("20703040537")!.skillVariants![0].skill.parameters.duration, 20);
  assert.ok(getPerkByItemId("20703040545")?.description?.includes("70%"));
  assert.equal(getPerkByItemId("20703040780")?.name, "雷击强化");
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
  assert.deepEqual(weapons.map(weapon => weapon.name), ["四维势", "唐刀-阿赖耶识", "破晓链锯刀", "蚀梦", "冬日冰镐"]);
  for (const { name } of weapons) {
    assert.ok(fs.existsSync(`public/icons/weapons/normal/${name}.png`));
    assert.ok(fs.existsSync(`public/webp/icons/weapons/normal/${name}.webp`));
  }
  const perks = getReleasePreview()!.perks.map(entry => entry.perk);
  assert.equal(getWeaponExclusivePerks(perks, "四维势").online.length, 2);
  assert.equal(getWeaponExclusivePerks(perks, "四维势", "preview").online.length, 0);
  const variant = getPerkByItemId("20703040781")!.skillVariants![0];
  assert.equal(variant.reference.operation, "modify");
  assert.equal(variant.skill.gameSkillId, 5004900);
  assert.equal(variant.skill.parameters.duration, 15);
  assert.equal(variant.skill.parameters.cooldown, 30);
});

test("5286277 keeps the four changed perks and their live effects distinct", () => {
  const { perks, hotfix } = getReleasePreview()!;
  const changed = perks.filter(entry => entry.change === "changed");
  for (const item of hotfix.filter(entry => entry.href.startsWith("/perks/"))) {
    assert.ok(changed.some(entry => item.href === `/perks/${entry.perk.slug}`), item.name);
  }
  assert.match(hotfix.find(entry => entry.name === "光暗冷焰")!.detail, /70%.*100%/);
  assert.match(hotfix.find(entry => entry.name === "光暗死神")!.detail, /25%/);
  const description = (id: string) => {
    const perk = changed.find(entry => entry.perk.itemId === id)?.perk;
    assert.ok(perk?.description, id);
    return perk.description.replace(/<[^>]+>/g, "");
  };
  assert.match(description("20703040546"), /追踪弹伤害增加100%/);
  assert.match(description("20703040551"), /25%射击伤害/);
  const shot = getPerkByItemId("20703040551")?.effectValues?.find(effect => effect.label === "射击伤害");
  assert.deepEqual(shot?.stages.map(stage => stage.value), ["+25%", "+75%"]);
  assert.match(description("20703040544"), /180秒.*33%、66%、100%.*满射速开火.*5%.*冷却1秒/);
  assert.match(description("20703040550"), /每4秒.*强化状态，持续8秒.*0.5秒/);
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
  // Deadly Link uses Kuwu_DeadlyLink.DamageShareRatio. HpCalScale alone does not establish a buff.
  assert.ok(!balance.some(row => row.source.includes("121900102") || row.label.includes("致命链接")));
  // S4 patch 5010687 already used 70%, even though the older Wiki lock still held 40%.
  assert.ok(!balance.some(row => row.source.includes("120600174")));
  assert.equal(balance.filter(row => row.source.startsWith("WeaponFeelParamTable#") && row.mode === "基础配置").length, 5);
  const stages = (target: string, label: string, mode?: string) => {
    const row = balance.find(change => change.target === target && change.label === label && (!mode || change.mode === mode));
    assert.ok(row, `${target} · ${label}`);
    return [row.before, row.initial, row.after].map(value => formatPreviewBalance(value, row.format));
  };
  assert.deepEqual(stages("弱点汲弹", "命中印记回弹冷却"), ["—", "0.5 秒", "0.7 秒"]);
  assert.deepEqual(stages("纯白之光", "弱点伤害增加"), ["70%", "150%", "100%"]);
  assert.deepEqual(stages("层流冷焰", "冷焰飞弹·攻击力系数"), ["20%", "50%", "20%"]);
  assert.deepEqual(stages("光暗死神", "光能量加成持续时间"), ["15 秒", "10 秒", "15 秒"]);
  assert.deepEqual(stages("光暗雷击", "主目标·攻击力系数", "猎场"), ["—", "90%", "65%"]);
  assert.deepEqual(stages("光暗雷击", "主目标·攻击力系数", "塔防"), ["—", "80%", "55%"]);
  assert.deepEqual(stages("极寒领域", "冰凌弹直击伤害提升"), ["—", "—", "130%"]);
  assert.deepEqual(stages("夜影之逝", "换弹结束至可开火间隔"), ["0 秒", "0.794302 秒", "0 秒"]);
  assert.equal(new Set(balance.map(change => change.source)).size, balance.length);
});

test("official deltas include live reversals of interim changes", () => {
  const { balance } = getReleasePreview()!;
  const delta = (target: string, label?: string) => {
    const row = balance.find(change => change.target === target && (!label || change.label === label));
    assert.ok(row);
    return formatPreviewDelta(row);
  };
  assert.equal(delta("纯白之光"), "较原服 +30 个百分点");
  assert.equal(delta("层流冷焰"), "恢复原服数值");
  assert.equal(delta("光暗雷击"), "原服无此项");
  assert.equal(delta("极寒领域", "冰凌弹直击伤害提升"), "正式版新增");
  assert.equal(delta("光暗死神", "光能量加成层数上限"), "较原服 -2");
  assert.equal(delta("精绝兽神"), "恢复原服数值");
  assert.equal(delta("夜影之逝"), "恢复原服数值");
  assert.equal(delta("幽冥毒皇"), "较原服 +0.021676 秒");
});

test("S4.5 talent rows use the official lock and the original talent route", () => {
  assert.equal(NUM_MODIFIER_RESOLVER.getRow("lc:111031069_1_0").baseValue, 0.015);
  const { tree, passives } = getReleasePreview()!.talent;
  const reviews = [...registry.providers, ...registry.exclusions].filter(row => row.source.type === "season-talent" && row.source.season === "s4.5");
  assert.equal(reviews.length, tree.nodes.length + passives.length);
  const source = { type: "season-talent" as const, season: "s4.5", tree: "rift-focus", nodeId: "4040301" };
  assert.ok(getProviderRelationsForSource(source).length > 0);
  assert.equal(resolveMultiplierSourceHref(source), "/guides/season-talents/s4/rift-focus?node=4040301");
});

test("unfinished preview drafts stay out of the frozen catalog and parallel detail owners are removed", () => {
  assert.equal(getPerkPreviewCatalog(), null);
  const { perks } = getReleasePreview()!;
  assert.equal(perks.filter(entry => entry.change === "new").length, 16);
  assert.equal(perks.filter(entry => entry.change === "changed").length, 6);
  assert.ok(!perks.some(entry => entry.perk.itemId === "20703040545"));
  assert.ok(perks.every(entry => !entry.perk.slug.startsWith("preview/") && entry.perk.description));
  assert.equal(getPerkByItemId("20703040657"), undefined);
  assert.equal(getPerkByItemId("20703040657", "preview"), undefined);
  assert.equal(fs.existsSync("data/release-preview/weapon-lock.json"), false);
  assert.equal(fs.existsSync("data/release-preview/talent.json"), false);
});
