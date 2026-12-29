import Image from "next/image";
import { getAssetPath } from "@/lib/path";

export function EnemyPortrait({ image, large = false }: { image?: string; large?: boolean }) {
  return (
    <span className={`relative flex shrink-0 items-center justify-center overflow-hidden ${large
      ? "size-28 rounded-control bg-surface-2 sm:size-44" : "aspect-square w-full @max-[14rem]/enemy:aspect-[5/6]"}`}>
      {image ? (
        <Image alt="" src={getAssetPath(image)} fill sizes={large ? "176px" : "100px"}
          className="not-prose object-contain @max-[14rem]/enemy:object-cover" />
      ) : <span className="text-xs text-foreground-subtle">暂无图像</span>}
    </span>
  );
}
