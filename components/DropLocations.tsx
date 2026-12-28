import { Fragment, useState } from "react";
import { groupSources, type DropSource, type DropStage } from "@/lib/collection-catalog";

function Location({ map, stages, onMap }: {
  map: string;
  stages: DropStage[];
  onMap?: (map: string) => void;
}) {
  const historical = stages.every(stage => !stage.current.length);
  const marker = <span className="ml-1 inline-block text-xs text-foreground-muted">历史</span>;
  const label = <>{map}{historical && marker}</>;
  return (
    <span className={`grid grid-cols-[35fr_30fr_35fr] gap-y-1 wrap-anywhere md:grid-cols-[24fr_21fr_21fr] ${onMap ? "items-center py-1" : ""}`}>
      <span className="pr-2" style={{ gridRow: `span ${stages.length}` }}>
        {onMap ? (
          <button type="button" aria-label={`查看${map}全部掉落物`} onClick={() => onMap(map)}
            className="min-h-9 text-left text-accent-prose hover:underline focus-visible:underline focus-visible:outline-none">
            {label}
          </button>
        ) : label}
      </span>
      {stages.map(({ boss, current, history }) => (
        <Fragment key={boss}>
          <span className="pr-2">{boss || "—"}</span>
          <span>
            {[...current, ...history].map((level, i, levels) => (
              <span key={`${i < current.length}/${level}`} className="inline-block">
                {level || "—"}{!historical && i >= current.length && marker}{i < levels.length - 1 && "、"}
              </span>
            ))}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

export function DropLocations({ sources, expandable, onMap }: {
  sources: DropSource[];
  expandable?: boolean;
  onMap?: (map: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const maps = groupSources(sources);
  // 只多一张地图时直接显示，省去同样占一行的展开按钮。
  const count = onMap || maps.length <= 3 ? maps.length : 2;
  const more = maps.length - count;
  const locations = maps.map(row => <Location key={row.map} {...row} onMap={onMap} />);
  return (
    <span className={onMap ? "block divide-y divide-line-subtle" : "grid gap-y-1 text-xs leading-5 sm:text-sm"}>
      {locations.slice(0, count)}
      {more > 0 && (expandable ? (
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
          className="min-h-10 justify-self-start text-xs text-accent-prose hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-8">
          {expanded ? "收起地图 ↑" : `另有 ${more} 张地图 ↓`}
        </button>
      ) : <span className="text-xs text-accent-prose">另有 {more} 张地图 →</span>)}
      {expanded && locations.slice(count)}
    </span>
  );
}
