import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { cache } from "react";
import { getMDXList } from "@/lib/mdx";
import { trapSchema } from "@/lib/trap-schema";
import type { Trap } from "@/types";

function parseTrap(item: { slug: string; [key: string]: unknown }): Trap {
  const parsed = trapSchema.safeParse(item);
  if (!parsed.success) throw new Error(`data/traps/${item.slug}.mdx: ${parsed.error.message}`);
  return parsed.data;
}

export async function getAllTraps(): Promise<Trap[]> {
  return getMDXList("traps").map(parseTrap);
}

// Metadata and the article share the same single-file read within a render.
export const getTrapArticle = cache((slug: string) => {
  const name = decodeURIComponent(slug);
  if (!name || /[\\/:]/.test(name)) return null;
  const file = path.join(process.cwd(), "data/traps", name + ".mdx");
  if (!fs.existsSync(file)) return null;
  const { content, data } = matter.read(file);
  if (data.draft && process.env.NODE_ENV !== "development") return null;
  return { trap: parseTrap({ ...data, slug: name }), content };
});

export async function getTrapBySlug(slug: string): Promise<Trap | null> {
  return getTrapArticle(slug)?.trap ?? null;
}
