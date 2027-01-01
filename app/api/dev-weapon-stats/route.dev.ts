import { getAllResolvedWeapons } from "@/lib/weapons";
import { buildWeaponStats } from "@/scripts/generate-search-index";

export async function GET() {
  return Response.json(buildWeaponStats(await getAllResolvedWeapons("lc")));
}
