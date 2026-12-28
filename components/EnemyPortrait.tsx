import Image from "next/image";
import { getAssetPath } from "@/lib/path";

export function EnemyPortrait({ image, large = false }: { image?: string; large?: boolean }) {
  return (
    <span className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-control bg-surface-2 ${large
      ? "size-28 sm:size-44" : "size-16 @min-[62rem]:size-[4.5rem]"}`}>
      {image ? (
        <Image alt="" src={getAssetPath(image)} fill sizes={large ? "176px" : "72px"}
          className="not-prose object-contain" />
      ) : <span className="text-xs text-foreground-subtle">暂无图像</span>}
    </span>
  );
}
