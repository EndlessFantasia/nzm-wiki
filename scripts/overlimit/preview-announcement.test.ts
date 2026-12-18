import assert from "node:assert/strict";
import test from "node:test";
import published from "../../data/overlimit/current.json";
import announcement from "./current-announcement.json";
import { parseOverlimitCatalog } from "../../lib/overlimit-catalog";
import { applyPreviewAnnouncement } from "./preview-announcement";

test("official availability preserves card effects and map affixes and survives republishing", () => {
  const original = parseOverlimitCatalog(structuredClone(published));
  const result = applyPreviewAnnouncement(structuredClone(original), announcement, "scripts/overlimit/current-announcement.json");
  const superCritical = result.bonds!.find(bond => bond.name === "瞬暴")!.effects.find(effect => effect.count === 8)!;
  assert.equal(superCritical.description, "每次暴击50%概率触发会心一击，伤害翻3倍。");
  assert.equal(original.bonds!.find(bond => bond.name === "瞬暴")!.effects.find(effect => effect.count === 8)!.description, superCritical.description);
  const periods = result.mapRotation!.periods;
  assert.deepEqual(periods.map(period => [period.startDate, period.endDate]), [
    ["2026-12-17", "2026-12-20"],
    ["2026-12-21", "2026-12-27"],
    ["2026-12-28", "2027-01-03"],
    ["2027-01-04", "2027-01-10"],
    ["2027-01-11", "2027-01-18"],
  ]);
  for (const period of periods) {
    assert.deepEqual(period.maps.map(map => map.name), ["樱之城", "樱之渊", "朔望计划", "禁魔岛", "大都会x灵笼"]);
  }
  assert.equal(periods.at(-1)!.maps.length, 5);
  for (const card of result.cards) {
    assert.deepEqual(card.effectValues, original.cards.find(entry => entry.id === card.id)!.effectValues);
  }
  assert.deepEqual(result.independentDamage, original.independentDamage);
  for (const period of periods) for (const map of period.maps) {
    const source = original.mapRotation!.periods.find(entry => entry.startDate <= period.startDate && (!entry.endDate || entry.endDate >= period.startDate));
    assert.deepEqual(map.activeBonds, source!.maps.find(entry => entry.name === map.name)!.activeBonds);
  }
  assert.deepEqual(applyPreviewAnnouncement(structuredClone(result), announcement, "scripts/overlimit/current-announcement.json"), result);
});
