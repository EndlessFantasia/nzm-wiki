import { z } from "zod";

// 与 Worker 共享的白名单。周报仅接收展示字段，不保存上游原始包。
const num = z.number().int().nonnegative();
const label = z.string().max(256);
export const officialMap = z.object({
  mapId: num, mode: z.enum(["HUNT", "TOWER", "TIME_HUNT"]), name: label,
  clears: num, counts: z.record(label, num),
});
export type OfficialMap = z.infer<typeof officialMap>;
export const officialStats = z.object({
  maps: z.array(officialMap).max(512),
  areas: z.record(z.string().regex(/^\d+$/), label),
  mecha: z.object({ day: num, count: num }).nullable(),
  missing: z.array(z.enum(["HUNT", "TOWER", "TIME_HUNT", "config", "mecha"])).max(5),
  at: num,
});
export type OfficialStats = z.infer<typeof officialStats>;
export const weekEnd = z.string().regex(/^\d{8}$/).refine(value => {
  const date = new Date(`${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6)}T00:00:00Z`);
  return date.getUTCDay() === 0 && date.toISOString().slice(0, 10).replaceAll("-", "") === value;
});
const weeklyMap = z.object({
  name: label, games: num, wins: num, seconds: num, fastest: num,
});
const play = z.object({ games: num, wins: num, seconds: num, map: weeklyMap.nullable() });
export const weekParts = z.object({
  overview: z.object({ seconds: num, hunt: num, tower: num, rank: num, start: num, end: num }),
  hunt: play.extend({ weapons: z.array(z.object({ name: label, seconds: num })).max(3) }),
  tower: play.extend({ placed: num, traps: z.array(z.object({ name: label, count: num })).max(4) }),
  items: z.object({
    chests: num,
    drops: z.array(z.object({ name: label, map: label, time: label })).max(200),
    fragments: z.array(z.object({ name: label, start: num, end: num, required: num })).max(200),
  }),
  keyword: z.object({ keyword: label, eggs: z.array(z.object({ title: label, description: label })).max(100) }),
  partner: z.object({ games: num, totalGames: num, seconds: num, totalSeconds: num }).nullable(),
}).partial();
export const weeklyReport = z.object({
  date: weekEnd, at: num, parts: weekParts,
});
export type WeeklyReport = z.infer<typeof weeklyReport>;

export function mergeOfficialStats(old: OfficialStats | undefined, next: OfficialStats): OfficialStats {
  if (!old) return next;
  const ids = new Set(next.maps.map(m => m.mapId));
  return {
    ...next,
    areas: { ...old.areas, ...next.areas },
    maps: [...next.maps, ...old.maps.filter(m => next.missing.includes(m.mode) && !ids.has(m.mapId))],
    mecha: next.mecha ?? old.mecha,
  };
}
