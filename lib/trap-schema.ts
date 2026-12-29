import { z } from "zod";
import { placement, trapProjections, trapStats } from "./trap-projection";

const name = z.string().min(1);
const identity = z.strictObject({
  tower: z.number().int().positive(),
  role: z.enum(["输出", "控制", "对空", "阻挡", "维修"]),
  basis: z.enum(["持续命中", "整轮折算", "条件触发", "攻击期间", "单次事件", "辅助"]),
  note: name,
});

const article = {
  slug: name, title: name, description: name, tag: name.optional(),
  nickname: name.optional(), keywords: z.array(name).optional(),
};
const frontmatter = z.strictObject({
  ...article, profile: identity,
  draft: z.boolean().optional(), toc: z.boolean().optional(), "page-width": name.optional(),
});
const profile = identity.extend(trapStats);
export const trapSchema = z.object({
  ...article, ...placement, profile: profile.optional(),
}).refine(t => t.profile || t.tag?.includes("前瞻"), "正式陷阱缺少等级与机制数据");

export type TrapData = z.infer<typeof trapSchema>;
export type TrapProfile = z.infer<typeof profile>;

export function resolveTrap(item: { slug: string; [key: string]: unknown }): TrapData {
  const path = `data/traps/${item.slug}.mdx`;
  if (!item.profile && typeof item.tag === "string" && item.tag.includes("前瞻")) {
    return trapSchema.parse(item);
  }
  const parsed = frontmatter.safeParse(item);
  if (!parsed.success) throw new Error(`${path}: ${parsed.error.message}`);
  const { profile, ...page } = parsed.data;
  const row = trapProjections[profile.tower];
  if (!row || row.slug !== page.slug || row.slug !== page.title) {
    throw new Error(`${path}: 与正式服 TowerId ${profile.tower} 的身份不符`);
  }
  const { position, price, area, hp, power, limit, model, source } = row;
  return trapSchema.parse({
    ...page, position, price, area,
    profile: { ...profile, hp, power, limit, model, source },
  });
}
