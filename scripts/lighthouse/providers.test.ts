import assert from "node:assert/strict";
import test from "node:test";
import registryJson from "../../data/modifier-providers.json";
import evidence from "../../data/lighthouse/evidence.json";
import numerical from "../../data/lighthouse/numerical.json";
import { parseModifierProviderRegistry } from "../../lib/modifier-provider-registry";
import { createLighthouseModifierResolverSelector, NUM_MODIFIER_RESOLVER } from "../../lib/num-modifier-data";
import { getProviderResolver } from "../num-modifier/provider-resolver";
import { getLighthouseCard, getLighthouseCatalog } from "../../lib/lighthouse";
import { getProviderRelationsForSource, getSourcesForModifierType, resolveMultiplierSourceHref } from "../../lib/multiplier-data";
import { isLighthouseProvidersCurrent } from "./providers";

const registry = parseModifierProviderRegistry(registryJson);

test("all Lighthouse cards and bond stages have stable independent provider coverage", () => {
  assert.ok(isLighthouseProvidersCurrent(registry, evidence as Parameters<typeof isLighthouseProvidersCurrent>[1]));
  const reordered = { ...registry, providers: [...registry.providers].reverse(), exclusions: [...registry.exclusions].reverse() };
  assert.ok(!isLighthouseProvidersCurrent(reordered, evidence as Parameters<typeof isLighthouseProvidersCurrent>[1]));
  const s2Last = { ...registry, providers: [...registry.providers.filter(entry => entry.source.type !== "season-talent"), ...registry.providers.filter(entry => entry.source.type === "season-talent")] };
  assert.ok(isLighthouseProvidersCurrent(s2Last, evidence as Parameters<typeof isLighthouseProvidersCurrent>[1]));
  const entries = [...registry.providers, ...registry.exclusions];
  const catalog = getLighthouseCatalog();
  for (const card of catalog.cards) assert.equal(entries.filter(entry => entry.id === `lighthouse-card:s4.5:${card.id}`).length, 1);
  for (const bond of catalog.bonds!) for (const effect of bond.effects) {
    assert.equal(entries.filter(entry => entry.id === `lighthouse-bond:s4.5:${bond.name}:${effect.count}`).length, 1);
  }
});

test("Lighthouse Numerical cannot fall back to live or another season", () => {
  const selected = structuredClone(numerical);
  selected.rows["130047001_1_0"].BaseValue = 0.123;
  const select = createLighthouseModifierResolverSelector(selected);
  assert.equal(select("s4.5").getRow("lc:130047001_1_0").baseValue, 0.123);
  assert.throws(() => select("s4"), /Missing matching Lighthouse/);
  delete (selected.rows as Record<string, unknown>)["130047001_1_0"];
  assert.throws(() => createLighthouseModifierResolverSelector(selected)("s4.5").getRow("lc:130047001_1_0"), /not found|missing/i);
  assert.notEqual(getProviderResolver({ type: "lighthouse-card", season: "s4.5", id: "1317147001" }, NUM_MODIFIER_RESOLVER), NUM_MODIFIER_RESOLVER);
});

test("Lighthouse sources provide bidirectional links without same-ID overlimit placements", () => {
  const source = { type: "lighthouse-card" as const, season: "s4.5", id: "1315204001" };
  const relations = getProviderRelationsForSource(source);
  assert.ok(relations.length > 0);
  assert.ok(relations.every(relation => relation.sourceHref === "/lighthouse/1315204001#multiplier-provider"));
  for (const relation of relations) assert.ok(getSourcesForModifierType(relation.modifierTypeId).some(candidate => candidate.effectId === relation.effectId && candidate.sourceHref === relation.sourceHref));
  const bond = { type: "lighthouse-bond" as const, season: "s4.5", name: "血怒", count: 4 };
  assert.ok(getProviderRelationsForSource(bond).length > 0);
  const combo = getProviderRelationsForSource({ type: "lighthouse-bond", season: "s4.5", name: "疾风连", count: 6 });
  assert.deepEqual(combo, []);
  assert.equal(numerical.rows["112041210_1_0"].AttributeName, "Numerical.ExecutionCtx.HpCalScaleAdd");
  const psychic = getProviderRelationsForSource({ type: "lighthouse-bond", season: "s4.5", name: "灵能", count: 6 });
  assert.ok(psychic.length > 0);
  assert.deepEqual(getLighthouseCard("1315213001")!.tags.map(tag => tag.name), ["灵能", "储钱罐"]);
  assert.equal(resolveMultiplierSourceHref({ ...bond, anchor: "bond-血怒-4" }), "/lighthouse?module=bonds#bond-%E8%A1%80%E6%80%92-4");
  assert.deepEqual(getProviderRelationsForSource({ ...source, season: "s4" }), []);
  assert.deepEqual(getProviderRelationsForSource({ ...source, id: "1317137001" }), []); // New damage instance, not a damage multiplier.
});

test("requested cards and new bonds publish game prose while Numerical evidence stays independent", () => {
  const catalog = getLighthouseCatalog();
  assert.equal(Object.keys(evidence.displayDescriptions.cards).length, 8);
  assert.equal(Object.keys(evidence.displayDescriptions.bonds).length, 12);
  for (const [id, entry] of Object.entries(evidence.displayDescriptions.cards)) {
    assert.equal(getLighthouseCard(id)!.description, entry.text);
    assert.doesNotMatch(entry.text, /未核验|待核实/);
  }
  for (const [key, entry] of Object.entries(evidence.displayDescriptions.bonds)) {
    const stage = evidence.bondStages.find(stage => stage.passive === key)!;
    assert.equal(catalog.bonds!.find(bond => bond.name === stage.name)!.effects.find(effect => effect.count === stage.count)!.description, entry.text);
    assert.doesNotMatch(entry.text, /未核验|待核实/);
  }
  assert.match(getLighthouseCard("1317134001")!.description, /上限提升2倍/);
  assert.match(getLighthouseCard("1317139001")!.description, /10只怪/);
  assert.ok(getLighthouseCard("1317139001")!.verification);
  assert.match(getLighthouseCard("1317147001")!.description, /75层.*300/);
  assert.ok(getLighthouseCard("1317147001")!.verification);
  assert.equal(evidence.damageRows["121900101_1"].HpCalScale, 0.223);
  assert.equal(evidence.damageRows["112044002_1"].HpCalScale, 7.35);
  assert.match(catalog.bonds!.find(bond => bond.name === "灵能")!.effects.find(effect => effect.count === 4)!.description, /上限\+2.*返还50%/);
});
