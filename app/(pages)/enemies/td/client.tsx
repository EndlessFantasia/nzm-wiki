"use client";

import type { Enemy } from "@/types";
import { EnemyCatalog } from "@/components/EnemyCatalog";

export default function TDEnemiesClient({ enemies, showHeading = true }: { enemies: Enemy[]; showHeading?: boolean }) {
  return <EnemyCatalog scope="td" tower={enemies} embedded={!showHeading} />;
}
