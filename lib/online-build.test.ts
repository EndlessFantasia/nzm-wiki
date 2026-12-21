import assert from "node:assert/strict";
import test from "node:test";
import { getBuildCatalog, buildRules } from "./build-catalog";
import { buildDocument, checkLoadout } from "./build-document";
import { defaultTalent, newDocument, onlineCard } from "./online-build";
import { setTalentNodeLevel } from "./season-talent-builder";
import { changeWeapon } from "../components/build-guides/LoadoutEditor";

test("all current talent trees and editor allocations match the publication rules", async () => {
  const catalog = await getBuildCatalog();
  const rules = buildRules(catalog);
  const doc = newDocument(catalog);
  doc.title = "猎场";
  assert.equal(catalog.trees.length, 4);
  for (const tree of catalog.trees) {
    doc.talent = defaultTalent(tree);
    for (const node of tree.nodes) {
      doc.talent.levels = setTalentNodeLevel(tree, doc.talent.levels, node.id, node.maxLevel);
      assert.equal(checkLoadout(buildDocument.parse(doc), rules), null, node.name);
    }
    const card = onlineCard(catalog, doc, "作者", "guide");
    assert.equal(card?.talent.treeName, tree.name);
    assert.equal(card?.talent.light.energy, "light");
    assert.equal(card?.talent.dark.energy, "dark");
  }
});

test("a 34 point guide can refund one level without losing the other general talents", async () => {
  const catalog = await getBuildCatalog();
  const tree = catalog.trees.find((t) => t.id === "rift-focus")!;
  const doc = newDocument(catalog);
  doc.title = "开荒";
  doc.summary = "34 点";
  doc.talent = defaultTalent(tree);
  const adjust = (id: string, value: number) => {
    doc.talent.levels = setTalentNodeLevel(tree, doc.talent.levels, id, value);
  };
  for (const node of tree.nodes) {
    if (!node.isRoot && node.column <= 5) adjust(node.id, node.maxLevel);
  }
  const route = () => onlineCard(catalog, buildDocument.parse(doc), "作者", "id")?.talent.route;
  assert.equal(route(), "40 / 40 点");
  adjust("4040605", 4);
  assert.equal(route(), "39 / 40 点");
  adjust("4040405", 1);
  adjust("4040205", 4);
  assert.equal(route(), "34 / 40 点");
  assert.equal(doc.talent.levels["4040605"], 4);
  assert.equal(checkLoadout(doc, buildRules(catalog)), null);
});

test("one optional plain-text code belongs to the entire loadout", async () => {
  const catalog = await getBuildCatalog();
  const doc = { ...newDocument(catalog), title: "改枪码" };
  assert.equal(buildDocument.parse(doc).loadoutCode, undefined);
  const parsed = buildDocument.parse({ ...doc, loadoutCode: "  示例-001 " });
  assert.equal(onlineCard(catalog, parsed, "作者", "id")?.loadoutCode, "示例-001");
  for (const loadoutCode of [{ primary: "a", secondary: "b" }, 12, "a\nb", "a".repeat(257)]) {
    assert.equal(buildDocument.safeParse({ ...doc, loadoutCode }).success, false);
  }
});

test("switching weapons keeps the loadout code and clears only incompatible plugins", async () => {
  const catalog = await getBuildCatalog();
  const doc = newDocument(catalog);
  const rules = buildRules(catalog);
  const weapon = catalog.weapons.find((w) => w.slug !== doc.weapons.primary && w.useType === "主武器" &&
    w.weaponTypeId !== rules.weapons[doc.weapons.primary].weaponTypeId)!;
  const plugin = catalog.perks.find((p) => p.weaponType.includes(rules.weapons[doc.weapons.primary].weaponTypeId!) &&
    !p.weaponType.includes(weapon.weaponTypeId!))!;
  const general = catalog.perks.find((p) => p.slot !== plugin.slot && !p.weaponNames.length && !p.weaponType.length)!;
  const equipped = { ...doc.perks.primary, [plugin.slot]: plugin.slug, [general.slot]: general.slug };
  doc.perks.primary = equipped;
  doc.loadoutCode = "背包示例";
  assert.equal(checkLoadout(doc, rules), null);
  const next = changeWeapon(doc, catalog, "primary", weapon.slug);
  assert.equal(next.loadoutCode, "背包示例");
  assert.equal(next.perks.primary[plugin.slot], "");
  assert.equal(next.perks.primary[general.slot], general.slug);
  assert.equal(checkLoadout(next, rules), null);
});
