"use client";

import { BOSS_DIFFICULTIES } from "@/lib/boss-health";
import { useBossDifficulty } from "@/components/BossDifficultyProvider";

export function BossDifficultyControl({
  className = "",
  label = "选择首领血量难度",
  bossOnly = false,
  compact = false,
}: {
  className?: string;
  label?: string;
  bossOnly?: boolean;
  compact?: boolean;
}) {
  const { difficulty, ready, setDifficulty } = useBossDifficulty();
  const options = bossOnly
    ? BOSS_DIFFICULTIES.filter((option) => option.value !== "overlimit")
    : BOSS_DIFFICULTIES;

  return (
    <div className={className}>
      {!compact && <h2 className="mb-3 text-base font-semibold text-foreground-secondary">血量难度</h2>}
      <div
        role="group"
        aria-label={label}
        aria-busy={!ready}
        className={`inline-grid min-h-11 max-w-full rounded-control border border-line bg-surface-inset p-1 ${bossOnly ? "grid-cols-3" : "grid-cols-4"} ${compact ? "grow" : ""}`}
      >
        {options.map((option) => {
          const selected = ready && difficulty === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => setDifficulty(option.value)}
              className={`min-h-11 touch-manipulation rounded-control py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:underline focus-visible:underline-offset-4 ${
                compact ? "min-w-11 px-1 @min-[38rem]:min-w-16 @min-[38rem]:px-3" : "min-w-16 px-3"
              } ${
                selected
                  ? "bg-[#d1ac69]/20 text-[#efd59f]"
                  : "text-foreground-muted hover:bg-surface-3 hover:text-foreground-strong"
              } ${ready ? "" : "animate-pulse text-transparent"}`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
