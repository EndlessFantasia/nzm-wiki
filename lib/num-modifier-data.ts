import rawLock from "@/data/num-modifier-lock.json";
import rawPerkPreview from "@/data/perk-preview-modifiers.json";
import rawLighthouse from "@/data/lighthouse/numerical.json";
import rawSemantics from "@/data/num-modifier-semantics.json";
import { z } from "zod";
import { parseNumModifierDataLock } from "@/lib/num-modifier-data-lock";
import { createNumModifierResolver } from "@/lib/num-modifier";
import { parseNumModifierSemantics } from "@/lib/num-modifier-semantics";
import { getActivePreview, getPreviewSeasonKey, isPreviewSeason } from "@/lib/content-preview";

export const NUM_MODIFIER_LOCK = parseNumModifierDataLock(rawLock);
export const NUM_MODIFIER_SEMANTICS = parseNumModifierSemantics(rawSemantics);
export const NUM_MODIFIER_RESOLVER = createNumModifierResolver(
  NUM_MODIFIER_LOCK,
  NUM_MODIFIER_SEMANTICS,
);

const perkPreviewSchema = z.strictObject({
  schema_version: z.literal(1),
  season: z.string().regex(/^[a-z0-9][a-z0-9.-]*$/).refine(value => !isPreviewSeason(value)),
  source: z.strictObject({
    path: z.string().trim().min(1),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  rows: z.record(z.string().trim().min(1), z.object({
    ID: z.number().int().positive(),
    Level: z.number().int().positive(),
    AttributeName: z.string().trim().min(1),
    GPModifierOp: z.string().trim().min(1),
    BaseValue: z.number().finite(),
    CoefValue: z.number().finite(),
  }).catchall(z.json())),
});

/** Preview overrides require an explicit preview consumer; the official Lock is immutable. */
export function createPerkModifierResolverSelector(
  previewEvidence: unknown,
  activePreview: ReturnType<typeof getActivePreview> | null = getActivePreview(),
) {
  const preview = perkPreviewSchema.parse(previewEvidence);
  const previewRows = Object.fromEntries(
    Object.entries(preview.rows).map(([rowName, raw]) => [
      rowName,
      { row_name: rowName, raw },
    ]),
  );
  const previewResolver = createNumModifierResolver(
    {
      ...NUM_MODIFIER_LOCK,
      rows: { lc: previewRows },
    },
    NUM_MODIFIER_SEMANTICS,
  );
  return (season: unknown) => {
    if (!isPreviewSeason(season)) return NUM_MODIFIER_RESOLVER;
    if (!activePreview || season !== getPreviewSeasonKey(activePreview) || preview.season !== activePreview.season) {
      throw new Error(`Missing matching preview Numerical evidence for ${season}`);
    }
    return previewResolver;
  };
}

let previewResolver: ReturnType<typeof createPerkModifierResolverSelector> | undefined;
export function getPerkModifierResolver(season: unknown) {
  if (!isPreviewSeason(season)) return NUM_MODIFIER_RESOLVER;
  previewResolver ??= createPerkModifierResolverSelector(rawPerkPreview);
  return previewResolver(season);
}

/** The mode and season must match; a missing Lighthouse row never falls back to another mode. */
export function createLighthouseModifierResolverSelector(evidence: unknown) {
  const selected = perkPreviewSchema.parse(evidence);
  const resolver = createNumModifierResolver({
    ...NUM_MODIFIER_LOCK,
    rows: { lc: Object.fromEntries(Object.entries(selected.rows).map(([row_name, raw]) => [row_name, { row_name, raw }])) },
  }, NUM_MODIFIER_SEMANTICS);
  return (season: string) => {
    if (season !== selected.season) throw new Error(`Missing matching Lighthouse Numerical evidence for ${season}`);
    return resolver;
  };
}

let lighthouseResolver: ReturnType<typeof createLighthouseModifierResolverSelector> | undefined;
export function getLighthouseModifierResolver(season: string) {
  lighthouseResolver ??= createLighthouseModifierResolverSelector(rawLighthouse);
  return lighthouseResolver(season);
}
