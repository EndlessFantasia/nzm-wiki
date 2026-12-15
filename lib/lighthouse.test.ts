import assert from "node:assert/strict";
import test from "node:test";
import { getLighthouseCard, getLighthouseCatalog, lighthouseCatalogSchema } from "./lighthouse";
import { getOverlimitCatalog } from "./overlimit";
import { createLighthouseSearchItems } from "../scripts/generate-search-index";
import { resolveSiteNavigation } from "./site-navigation";

test("Lighthouse keeps its own 195-card pool and different bond assignments for the same ID", () => {
  const lighthouse = getLighthouseCatalog(), overlimit = getOverlimitCatalog();
  assert.equal(lighthouse.cards.length, 195);
  assert.equal(lighthouse.newCardIds.length, 18);
  assert.equal(lighthouse.bonds?.length, 10);
  assert.deepEqual(getLighthouseCard("1315204001")?.tags.map(tag => tag.name), ["疾风连", "储钱罐"]);
  assert.notDeepEqual(overlimit.cards.find(card => card.id === "1315204001")?.tags.map(tag => tag.name), ["疾风连", "储钱罐"]);
  assert.ok(!overlimit.cards.some(card => lighthouse.newCardIds.includes(card.id)));
  assert.ok(lighthouse.cards.every(card => card.weight === undefined));
  const survival = lighthouse.bonds?.find(bond => bond.name === "壁垒")?.effects.find(effect => effect.count === 2);
  assert.equal(survival?.description, "提高生命上限，治疗效果+20%。");
});

test("Lighthouse rejects an unrelated projection and unknown bonds", () => {
  assert.equal(lighthouseCatalogSchema.safeParse(getOverlimitCatalog()).success, false);
  const catalog = structuredClone(getLighthouseCatalog());
  catalog.cards[0].tags[0].name = "不存在的羁绊";
  assert.equal(lighthouseCatalogSchema.safeParse(catalog).success, false);
});

test("new-mode search and navigation stay inside Lighthouse routes", () => {
  const documents = createLighthouseSearchItems();
  assert.equal(documents.length, 197);
  assert.ok(documents.every(document => document.path.startsWith("/lighthouse")));
  assert.ok(documents.find(document => document.path === "/lighthouse#bonds")?.keywords.includes("储钱罐"));
  assert.equal(resolveSiteNavigation({ pathname: "/lighthouse/1317131001" })?.activeItemId, "lighthouse");
});
