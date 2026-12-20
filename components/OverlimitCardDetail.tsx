import Image from "next/image";
import { Layers3 } from "lucide-react";
import {
  OVERLIMIT_QUALITY_STYLES,
  OVERLIMIT_SLOT_LABELS,
  OverlimitTagBadge,
  OverlimitWeaponApplicability,
} from "@/components/OverlimitCardMeta";
import { OverlimitEffectValues } from "@/components/OverlimitEffectValues";
import { renderInlineDescription } from "@/components/InlineDescription";
import { getAssetPath } from "@/lib/path";
import type { OverlimitCard } from "@/types";

export function OverlimitCardDetail({ card, sourceSeason, sourceMode, showSourceBadges = true }: { card: OverlimitCard; sourceSeason?: string; sourceMode?: "overlimit" | "lighthouse"; showSourceBadges?: boolean }) {
  const qualityStyle =
    OVERLIMIT_QUALITY_STYLES[card.quality] ?? OVERLIMIT_QUALITY_STYLES[4];

  return (
    <article
      className={`overflow-hidden rounded-panel border-2 ${qualityStyle.border} ${qualityStyle.bg}`}
    >
      <div aria-hidden="true" className={`h-1 w-full ${qualityStyle.bar}`} />
      <header className="flex items-start gap-4 p-4 sm:items-center sm:gap-6 sm:p-6">
        <Image
          src={getAssetPath(card.icon)}
          alt={card.name}
          width={128}
          height={128}
          priority
          className="h-24 w-24 shrink-0 object-contain sm:h-32 sm:w-32"
          style={{ filter: qualityStyle.iconFilter }}
        />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-foreground-strong sm:text-2xl">{card.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex min-h-8 items-center rounded-badge border border-current/25 bg-black/10 px-2.5 py-1 text-sm font-medium ${qualityStyle.text}`}
            >
              {qualityStyle.label}
            </span>
            {card.slot !== undefined && <span className="inline-flex min-h-8 items-center gap-1.5 rounded-badge border border-line bg-surface-inset/35 px-2.5 py-1 text-sm text-foreground-secondary">
              <Layers3 aria-hidden="true" className="h-4 w-4 text-foreground-subtle" />
              {OVERLIMIT_SLOT_LABELS[card.slot]}
            </span>}
            {card.tags.map((tag) => (
              <OverlimitTagBadge key={tag.id} tag={tag} />
            ))}
          </div>
        </div>
      </header>

      <section className="border-t border-line-subtle px-4 py-5 sm:px-6">
        <h2 className="mb-2 text-sm font-medium text-foreground-muted">
          卡片效果
        </h2>
        <p className="whitespace-pre-line text-base leading-7 text-foreground-secondary">
          {renderInlineDescription(card.description)}
        </p>
      </section>

      <OverlimitEffectValues card={card} variant="detail" sourceSeason={sourceSeason} sourceMode={sourceMode} showSourceBadges={showSourceBadges} />

      {(card.applicabilityKnown !== false || sourceMode !== "lighthouse" || card.weight !== undefined) && <div className="flex flex-wrap border-t border-line-subtle">
        {(card.applicabilityKnown !== false || sourceMode !== "lighthouse") && <section className="min-w-0 flex-1 px-4 py-5 sm:px-6">
          <h2 className="mb-3 text-sm font-medium text-foreground-muted">
            适用武器
          </h2>
          {card.applicabilityKnown === false ? <p className="text-sm text-foreground-muted">适用范围待核实</p> : <OverlimitWeaponApplicability
            weaponType={card.weaponType}
            weaponNames={card.weaponNames}
          />}
        </section>}

        {card.weight !== undefined && <section className="w-full border-t border-line-subtle px-4 py-5 sm:w-56 sm:border-l sm:border-t-0 sm:px-6">
          <h2 className="mb-3 text-sm font-medium text-foreground-muted">
            抽取权重
          </h2>
          <p className="text-3xl font-bold tabular-nums text-[#e2c38b]">
            {card.weight}
          </p>
          <p className="mt-2 text-xs leading-5 text-foreground-subtle">
            随机池内的相对权重；实际概率还受品质、等级和候选池影响。
          </p>
        </section>}
      </div>}
    </article>
  );
}
