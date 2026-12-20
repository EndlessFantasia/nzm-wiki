import { ArrowRight, Layers3 } from "lucide-react";
import { MultiplierSourceBadges } from "@/components/MultiplierBadges";
import {
  getOverlimitBondSurfaceStyle,
  OverlimitBondIcon,
} from "@/components/OverlimitCardMeta";
import type { OverlimitBondCatalog as OverlimitBondCatalogData } from "@/types";

interface OverlimitBondCatalogProps {
  catalog: OverlimitBondCatalogData;
  sourceSeason?: string;
  sourceMode?: "overlimit" | "lighthouse";
  showSourceBadges?: boolean;
  onSearchBond: (bondName: OverlimitBondCatalogData[number]["name"]) => void;
}

export function OverlimitBondCatalog({
  catalog,
  sourceSeason,
  sourceMode = "overlimit",
  showSourceBadges = true,
  onSearchBond,
}: OverlimitBondCatalogProps) {
  const groupedBonds = new Map<
    string,
    { counts: number[]; bonds: OverlimitBondCatalogData }
  >();
  for (const bond of catalog) {
    const counts = [...new Set(bond.effects.map((effect) => effect.count))].sort(
      (a, b) => a - b,
    );
    const signature = counts.join("-");
    const group = groupedBonds.get(signature);
    if (group) {
      group.bonds.push(bond);
    } else {
      groupedBonds.set(signature, { counts, bonds: [bond] });
    }
  }
  const groups = [...groupedBonds.entries()].sort(([, a], [, b]) => {
    // Higher final thresholds lead, without binding the layout to a season.
    for (
      let offset = 1;
      offset <= Math.max(a.counts.length, b.counts.length);
      offset++
    ) {
      const difference = (b.counts.at(-offset) ?? 0) - (a.counts.at(-offset) ?? 0);
      if (difference) return difference;
    }
    return 0;
  });
  const hasMultipleGroups = groups.length > 1;

  return (
    <section aria-labelledby="overlimit-bond-catalog-title">
      <header className="mb-6 border-b border-line-subtle pb-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-medium text-foreground-muted">
              <Layers3 aria-hidden="true" className="h-4 w-4" />
              {catalog.length} 种羁绊
            </p>
            <h2
              id="overlimit-bond-catalog-title"
              className="text-2xl font-bold text-foreground-strong"
            >
              羁绊效果
            </h2>
          </div>
          {!hasMultipleGroups && groups[0] && (
            <BondThresholds counts={groups[0][1].counts} />
          )}
        </div>
      </header>

      <div className="space-y-8">
        {groups.map(([signature, group]) => (
          <div key={signature}>
            {hasMultipleGroups && (
              <header className="mb-3 flex min-h-9 items-center justify-end">
                <BondThresholds counts={group.counts} />
              </header>
            )}
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {group.bonds.map((bond) => (
                <article
                  key={bond.name}
                  className="grid grid-rows-[4rem_auto_3.5rem] overflow-hidden rounded-card border border-line bg-surface-2"
                >
                  <header
                    className="flex min-h-16 items-center justify-between gap-3 border-b border-line px-4 py-3"
                    style={getOverlimitBondSurfaceStyle(bond.name)}
                  >
                    <h3 className="flex items-center gap-2 text-lg font-bold">
                      <OverlimitBondIcon name={bond.name} className="h-6 w-6" />
                      {bond.name}
                    </h3>
                    <span className="text-xs font-medium opacity-80">羁绊</span>
                  </header>

                  <ol
                    className="grid min-h-0 auto-rows-[minmax(5.5rem,1fr)] divide-y divide-line-subtle xl:auto-rows-[minmax(5rem,1fr)]"
                  >
                    {bond.effects.map((effect) => (
                      <li
                        key={effect.count}
                        id={`bond-${bond.name}-${effect.count}`}
                        className="grid min-h-0 grid-cols-[3.25rem_minmax(0,1fr)] scroll-mt-20"
                      >
                        <div className="flex items-center justify-center border-r border-line-subtle bg-surface-inset/35 px-2 text-sm font-bold tabular-nums text-foreground-secondary">
                          x{effect.count}
                        </div>
                        <div className="flex min-w-0 flex-col justify-center px-4 py-2 text-sm leading-5 text-foreground-secondary">
                          <p className="flow-root">
                            <span>{effect.description}</span>
                            {showSourceBadges && <MultiplierSourceBadges
                              source={sourceMode === "lighthouse"
                                ? { type: "lighthouse-bond", name: bond.name, count: effect.count, season: sourceSeason! }
                                : { type: "overlimit-bond", name: bond.name, count: effect.count, ...(sourceSeason ? { season: sourceSeason } : {}) }}
                              variant="catalog-inline"
                              className="!mt-0 !mr-0"
                            />}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>

                  <footer className="border-t border-line-subtle px-3 py-2">
                    <button
                      type="button"
                      onClick={() => onSearchBond(bond.name)}
                      aria-label={`检索${bond.name}羁绊对应卡片`}
                      className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-control px-3 text-sm font-medium text-foreground-muted transition-colors hover:bg-surface-3 hover:text-foreground-strong outline-none focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4"
                    >
                      检索对应卡片
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </footer>
                </article>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function BondThresholds({ counts }: { counts: number[] }) {
  return (
    <div className="flex items-center gap-1.5 text-sm tabular-nums text-foreground-muted">
      {counts.map((count) => (
        <span
          key={count}
          className="rounded-badge border border-line bg-surface-2 px-2 py-1 font-semibold text-foreground-secondary"
        >
          x{count}
        </span>
      ))}
    </div>
  );
}
