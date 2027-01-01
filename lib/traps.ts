import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { cache } from "react";
import { getMDXList } from "@/lib/mdx";
import { resolveTrap } from "@/lib/trap-schema";
import { trapProjections } from "@/lib/trap-projection";
import type { Trap } from "@/types";

export async function getAllTraps(): Promise<Trap[]> {
  const traps = getMDXList("traps").flatMap(entry => {
    try { return [resolveTrap(entry)]; }
    catch (error) {
      if (process.env.NODE_ENV !== "development") throw error;
      console.warn(`[陷阱目录] ${entry.slug} 暂不可用`, error);
      return [];
    }
  });
  if (process.env.NODE_ENV === "development") return traps;
  const ids = new Set(traps.flatMap(trap => trap.profile ? [trap.profile.tower] : []));
  for (const [id, row] of Object.entries(trapProjections)) {
    if (!ids.has(Number(id))) throw new Error(`缺少正式陷阱页面：${row.slug} (TowerId ${id})`);
  }
  return traps;
}

// Metadata and the article share the same single-file read within a render.
export const getTrapArticle = cache((slug: string) => {
  const name = decodeURIComponent(slug);
  if (!name || /[\\/:]/.test(name)) return null;
  const file = path.join(process.cwd(), "data/traps", name + ".mdx");
  if (!fs.existsSync(file)) return null;
  const { content, data } = matter.read(file);
  if (data.draft && process.env.NODE_ENV !== "development") return null;
  return { trap: resolveTrap({ ...data, slug: name }), content };
});

export async function getTrapBySlug(slug: string): Promise<Trap | null> {
  return getTrapArticle(slug)?.trap ?? null;
}
