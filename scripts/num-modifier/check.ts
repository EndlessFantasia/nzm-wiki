import fs from "node:fs";
import path from "node:path";

import { pathToFileURL } from "node:url";
import { getPerkSourceEntries } from "../perks/source";
import { createNumModifierResolver } from "../../lib/num-modifier";
import { parseNumModifierSemantics } from "../../lib/num-modifier-semantics";
import { checkNumModifierDataLock, readNumModifierDataLock } from "./lock";
import { loadModifierProviderRegistry } from "./provider-registry";
import { getProviderResolver } from "./provider-resolver";
import type { NumModifierDataLock } from "../../lib/num-modifier-data-lock";
import type { NumModifierSemantics } from "../../lib/num-modifier-semantics";

const root = process.cwd();

export function checkSemanticCoverage(lock: NumModifierDataLock, semantics: NumModifierSemantics): string[] {
  const issues = [...checkNumModifierDataLock(lock).issues];
  const resolver = createNumModifierResolver(lock, semantics);
  const lockedAttributeNames = new Set(
    Object.values(lock.rows.lc).map((row) => String(row.raw.AttributeName ?? "")),
  );
  for (const attributeName of lockedAttributeNames) {
    if (!Object.hasOwn(semantics.attributes, attributeName)) {
      issues.push(`attribute ${attributeName || "<empty>"} has no semantic disposition`);
    }
  }
  const descriptorNames = new Set(
    Object.values(lock.attribute_descriptions.lc).map((row) =>
      String(row.raw.attr_realname ?? ""),
    ),
  );
  const joined = [...lockedAttributeNames].filter(
    (attributeName) => attributeName && descriptorNames.has(attributeName),
  ).length;
  const missing = [...lockedAttributeNames].filter(
    (attributeName) => attributeName && !descriptorNames.has(attributeName),
  ).length;
  console.log(`Attribute connections: total=${lockedAttributeNames.size}, joined=${joined}, missing=${missing}.`);
  for (const [row, reviewed] of Object.entries(semantics.reviewed_semantics)) {
    // Every audited exception must match its declared signature, even if unused today.
    resolver.resolveEffect({ row: row as `lc:${string}`, field: "base" }, { recipient: reviewed.recipient });
  }
  return issues;
}

function run(): void {
  const lock = readNumModifierDataLock();
  const semantics = parseNumModifierSemantics(JSON.parse(
    fs.readFileSync(path.join(root, "data", "num-modifier-semantics.json"), "utf8"),
  ));
  const errors = checkSemanticCoverage(lock, semantics);
  const resolver = createNumModifierResolver(lock, semantics);
  const registry = loadModifierProviderRegistry();

  for (const entry of registry.providers) {
    for (const [index, application] of (entry.applications ?? []).entries()) {
      getProviderResolver(entry.source, resolver).resolveEffect(
        application.expression,
        application.context,
        `data/modifier-providers.json#${entry.id}.applications[${index}]`,
      );
    }
  }
  for (const entry of registry.exclusions) {
    for (const [index, application] of (entry.evidence?.applications ?? []).entries()) {
      getProviderResolver(entry.source, resolver).resolveEffect(
        application.expression,
        application.context,
        `data/modifier-providers.json#${entry.id}.evidence.applications[${index}]`,
      );
    }
  }
  // The consumer parses all bindings, templates, literal reasons and stage semantics.
  getPerkSourceEntries("current");
  getPerkSourceEntries("preview");

  if (errors.length > 0) {
    throw new Error(
      `Num Modifier V2 check failed:\n${errors.map((error) => `- ${error}`).join("\n")}`,
    );
  }
  console.log(
    `Num Modifier V2 check passed: ${lock.sources.lc.modifiers.row_count} locked rows, ` +
      `${lock.sources.lc.attribute_descriptions.row_count} attribute descriptions, ` +
      `${registry.providers.length} providers, ${registry.exclusions.length} exclusions.`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { run(); }
  catch (error) { console.error(error); process.exitCode = 1; }
}
