"use client";

import Image from "next/image";
import { useState, useSyncExternalStore } from "react";
import { getAssetPath } from "@/lib/path";

// S4 / S4.5 新地图：大都会×灵笼 50%，朔望计划 25%，禁魔岛 25%
const BACKDROP_IMAGES = [
  { src: "/webp/images/overlimit/maps/T_Bg_Loading_78.webp", weight: 50 },
  { src: "/webp/images/overlimit/maps/T_Bg_Loading_72.webp", weight: 25 },
  { src: "/webp/images/overlimit/maps/T_Bg_Loading_73.webp", weight: 25 },
] as const;

function pickWeightedIndex(): number {
  const total = BACKDROP_IMAGES.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < BACKDROP_IMAGES.length; i += 1) {
    roll -= BACKDROP_IMAGES[i].weight;
    if (roll < 0) return i;
  }
  return 0;
}

const clientPick = pickWeightedIndex();
const subscribe = () => () => {};

export function HomeBackdrop() {
  const pick = useSyncExternalStore(subscribe, () => clientPick, () => -1);
  const [loaded, setLoaded] = useState(false);

  return (
    <div aria-hidden="true" className="home-backdrop">
      {pick >= 0 && (
        <Image
          src={getAssetPath(BACKDROP_IMAGES[pick].src)}
          alt=""
          fill
          sizes="100vw"
          priority
          data-loaded={loaded || undefined}
          onLoad={() => setLoaded(true)}
        />
      )}
    </div>
  );
}
