import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { getLighthouseCatalog } from "../../lib/lighthouse";
import { getLighthouseModifierResolver } from "../../lib/num-modifier-data";
import { parseModifierProviderRegistry, type ModifierProviderRegistry, type ModifierProviderRegistrySource } from "../../lib/modifier-provider-registry";

type Evidence = {
  selections: Record<string, { row: string; field: "base" | "coefficient" }[]>;
  bondStages: { name: string; count: number; passive: string }[];
};

const isLighthouse = (entry: { source: ModifierProviderRegistrySource }) =>
  entry.source.type === "lighthouse-card" || entry.source.type === "lighthouse-bond";

/** Other projectors re-append their own entries, so freshness compares only the Lighthouse subset. */
export function isLighthouseProvidersCurrent(registry: ModifierProviderRegistry, evidence: Evidence) {
  const expected = projectLighthouseProviders(registry, evidence);
  return isDeepStrictEqual(registry.providers.filter(isLighthouse), expected.providers.filter(isLighthouse)) &&
    isDeepStrictEqual(registry.exclusions.filter(isLighthouse), expected.exclusions.filter(isLighthouse));
}

/** Consume only the same-version selections audited by the Lighthouse importer. */
export function projectLighthouseProviders(registry: ModifierProviderRegistry, evidence: Evidence) {
  const catalog = getLighthouseCatalog();
  const resolver = getLighthouseModifierResolver(catalog.season.id);
  const result = {
    ...registry,
    providers: registry.providers.filter(entry => !isLighthouse(entry)),
    exclusions: registry.exclusions.filter(entry => !isLighthouse(entry)),
  };
  function add(id: string, label: string, source: ModifierProviderRegistrySource, key: string, partial = false) {
    const expressions = [...new Map((evidence.selections[key] ?? []).map(expression => [JSON.stringify(expression), expression])).values()];
    const applications = expressions.flatMap(expression => {
      const effect = resolver.resolveEffect(expression, {}, `lighthouse:${key}`);
      return effect.facets.some(facet => facet.consumer === "damage") ? [{ expression, context: { recipient: effect.context.recipient } }] : [];
    });
    const basis = [`data/lighthouse/evidence.json#selections.${key}; importer compares consumed baseline facts and pins selected preview execution/configuration. Only attribute identity is indexed; dynamic stacking and final damage formulas are not inferred.`];
    if (applications.length) result.providers.push({ id, label, source, applications, evidence: { kind: "reviewed-chain", basis } });
    else result.exclusions.push({ id, label, source, reasonCode: partial ? "unverified-evidence" : "not-damage-multiplier",
      reason: partial ? "已确认机制仍有数值或执行语义缺口，未得到可登记的增伤属性链。" : "已审选定属性不产生增伤分面；额外伤害事件、跳弹与功能效果不作为伤害倍率登记。", evidence: { basis } });
  }
  for (const card of catalog.cards) add(`lighthouse-card:${catalog.season.id}:${card.id}`, `${card.name}（灯塔保卫战）`,
    { type: "lighthouse-card", season: catalog.season.id, id: card.id }, card.id, card.verification?.status === "partial");
  for (const bond of catalog.bonds ?? []) for (const effect of bond.effects) {
    const stage = evidence.bondStages.filter(stage => stage.name === bond.name && stage.count === effect.count);
    if (stage.length !== 1) throw new Error(`Missing or ambiguous Lighthouse bond evidence: ${bond.name}/${effect.count}`);
    add(`lighthouse-bond:${catalog.season.id}:${bond.name}:${effect.count}`, `${bond.name}（${effect.count}件·灯塔保卫战）`,
      { type: "lighthouse-bond", season: catalog.season.id, name: bond.name, count: effect.count }, stage[0].passive);
  }
  return parseModifierProviderRegistry(result);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = "data/modifier-providers.json";
  const registry = parseModifierProviderRegistry(JSON.parse(fs.readFileSync(file, "utf8")));
  const evidence = JSON.parse(fs.readFileSync("data/lighthouse/evidence.json", "utf8"));
  const expected = projectLighthouseProviders(registry, evidence);
  if (process.argv.includes("--write")) fs.writeFileSync(file, JSON.stringify(expected, null, 2) + "\n");
  else if (!isLighthouseProvidersCurrent(registry, evidence)) throw new Error("Lighthouse providers are stale; run tsx scripts/lighthouse/providers.ts --write");
  console.log(`Lighthouse provider coverage: ${getLighthouseCatalog().cards.length} cards and ${expected.providers.filter(entry => entry.source.type === "lighthouse-bond").length} damage bond stages; ${process.argv.includes("--write") ? "written" : "current"}.`);
}
