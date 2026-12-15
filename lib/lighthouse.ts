import { z } from "zod";
import data from "@/data/lighthouse/catalog.json";
import { overlimitCatalogSchema } from "@/lib/overlimit-catalog";

// Shared card presentation protocol, with an explicit, separate gameplay identity.
export const lighthouseCatalogSchema = z.strictObject({
  schemaVersion: z.literal(1),
  mode: z.literal("lighthouse"),
  season: overlimitCatalogSchema.shape.season,
  cards: overlimitCatalogSchema.shape.cards,
  bonds: overlimitCatalogSchema.shape.bonds,
  newCardIds: z.array(z.string().regex(/^\d+$/)),
}).superRefine((catalog, ctx) => {
  const ids = new Set(catalog.cards.map(card => card.id));
  if (ids.size !== catalog.cards.length) ctx.addIssue({ code: "custom", message: "重复灯塔卡片 ID" });
  const bonds = new Set(catalog.bonds?.map(bond => bond.name));
  for (const card of catalog.cards) for (const tag of card.tags) {
    if (!bonds.has(tag.name)) ctx.addIssue({ code: "custom", message: `灯塔卡片引用未知羁绊：${card.id}/${tag.name}` });
  }
  if (catalog.newCardIds.some(id => !ids.has(id))) ctx.addIssue({ code: "custom", message: "新增卡片不在灯塔卡池中" });
});

let catalog: z.infer<typeof lighthouseCatalogSchema> | undefined;

export function getLighthouseCatalog() {
  return catalog ??= lighthouseCatalogSchema.parse(data);
}

export function getLighthouseCard(id: string) {
  return getLighthouseCatalog().cards.find(card => card.id === id);
}
