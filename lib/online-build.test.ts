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

test("switching weapons clears only incompatible plugins", async () => {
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
  assert.equal(checkLoadout(doc, rules), null);
  const next = changeWeapon(doc, catalog, "primary", weapon.slug);
  assert.equal(next.perks.primary[plugin.slot], "");
  assert.equal(next.perks.primary[general.slot], general.slug);
  assert.equal(checkLoadout(next, rules), null);
});
