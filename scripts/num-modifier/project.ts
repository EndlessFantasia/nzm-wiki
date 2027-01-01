import { readFileSync } from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { writeGenerated } from "../write-generated";
import { numSkillDefinitionsSchema } from "../../lib/num-skill";

import {
  createNumModifierResolver,
  type NumModifierValueExpression,
} from "../../lib/num-modifier";
import { parseNumModifierSemantics } from "../../lib/num-modifier-semantics";
import { readNumModifierDataLock } from "./lock";
import { getProviderResolver } from "./provider-resolver";
import { loadModifierProviderRegistry } from "./provider-registry";

type JsonObject = Record<string, unknown>;

const root = process.cwd();
export const MODIFIER_INDEX_RUNTIME_PATH = path.join(
  root,
  "data",
  "modifier-index-runtime.json",
);
const SEMANTICS_PATH = path.join(root, "data", "num-modifier-semantics.json");

function readJson(filePath: string): JsonObject {
  const value = JSON.parse(readFileSync(filePath, "utf8")) as unknown;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Expected JSON object: ${filePath}`);
  }
  return value as JsonObject;
}

function unique(values: Iterable<string>): string[] {
  return [...new Set(values)];
}

type RuntimeEffect = {
  row: string;
  operation: string;
  attributeTypeId: string;
  attributeLabel: string;
  direction: string;
  recipient: string;
  facetIds: string[];
  reviewed: boolean;
};

export function generateModifierIndexRuntime(): JsonObject {
  const registry = loadModifierProviderRegistry();
  const lock = readNumModifierDataLock();
  const semantics = parseNumModifierSemantics(readJson(SEMANTICS_PATH));
  const resolver = createNumModifierResolver(lock, semantics);
  const knownFacetIds = new Set(
    Object.values(semantics.attribute_types).flatMap((type) =>
      Object.values(type.facets).flatMap((facet) => (facet ? [facet.id] : [])),
    ),
  );

  const providers = registry.providers.flatMap((provider) => {
    let { label, source } = provider;
    if (source.type === "weapon") {
      const { data } = matter.read(path.join(root, "data/weapons", source.slug + ".mdx"));
      if (data.draft === true) return [];
      const matches = numSkillDefinitionsSchema.parse(data.skills)
        .filter(skill => skill.modifier_sources?.includes(provider.id));
      if (matches.length !== 1) throw new Error(`${provider.id}: expected exactly one skill reference in ${source.slug}`);
      source = { ...source, skillName: matches[0].name };
      label = `${data.title}·${matches[0].name}`;
    }
    if (source.type === "card" && (provider.evidence.kind === "reviewed-override" || !provider.applications?.length)) {
      throw new Error(`${provider.id}: missing Numerical evidence for card`);
    }
    const providerResolver = getProviderResolver(provider.source, resolver);
    const effects: RuntimeEffect[] = [];
    for (const [index, application] of (provider.applications ?? []).entries()) {
      const resolved = providerResolver.resolveEffect(
        application.expression as NumModifierValueExpression,
        application.context,
        `data/modifier-providers.json#${provider.id}.applications[${index}]`,
      );
      if (!resolved.attribute.typeId) {
        throw new Error(
          `${provider.id} application ${application.expression.row} is not indexed`,
        );
      }
      effects.push({
        row: application.expression.row,
        operation: resolved.operation.code,
        attributeTypeId: resolved.attribute.typeId,
        attributeLabel: resolved.attribute.label,
        direction: resolved.direction,
        recipient: resolved.context.recipient,
        facetIds: resolved.facets.map((facet) => facet.id),
        reviewed: resolved.reviewed,
      });
    }
    const reviewedFacetIds = provider.reviewedFacetIds ?? [];
    for (const facetId of reviewedFacetIds) {
      if (!knownFacetIds.has(facetId)) {
        throw new Error(`${provider.id} uses unknown reviewed facet ${facetId}`);
      }
    }
    const facetIds = unique([
      ...effects.flatMap((effect) => effect.facetIds),
      ...reviewedFacetIds,
    ]);
    if (facetIds.length === 0) {
      throw new Error(`${provider.id} resolves to no index facet`);
    }
    return {
      id: provider.id,
      label,
      source,
      facetIds,
      effects,
      reviewedOverride: provider.evidence.kind === "reviewed-override",
    };
  });

  return {
    schemaVersion: 1,
    attributeTypes: Object.entries(semantics.attribute_types).map(
      ([id, type]) => ({ id, ...type }),
    ),
    attributes: Object.entries(semantics.attributes).flatMap(
      ([attributeName, attribute]) =>
        attribute.status === "indexed"
          ? [
              {
                attributeName,
                attributeTypeId: attribute.attribute_type,
                scope: attribute.scope,
                ...(attribute.qualifier
                  ? { qualifier: attribute.qualifier }
                  : {}),
              },
            ]
          : [],
    ),
    providers,
    exclusions: registry.exclusions.map((exclusion) => ({
      id: exclusion.id,
      label: exclusion.label,
      source: exclusion.source,
      reasonCode: exclusion.reasonCode,
      reason: exclusion.reason,
    })),
  };
}

export function writeModifierRuntimeProjections(): void {
  writeGenerated(MODIFIER_INDEX_RUNTIME_PATH, JSON.stringify(generateModifierIndexRuntime(), null, 2) + "\n");
}
