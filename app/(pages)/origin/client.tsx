"use client";

import { ChevronDown, RotateCcw, Search, X } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { HoverPreviewPanel } from "@/components/HoverPreviewPanel";
import { renderInlineDescription } from "@/components/InlineDescription";
import { MultiplierBadges } from "@/components/MultiplierBadges";
import { getProviderRelationsForSource } from "@/lib/multiplier-data";
import { filterOriginRunes, getOriginRuneHref, ORIGIN_RUNE_QUALITY_STYLES as qualityStyles,
  type OriginRune, type OriginRuneCatalog, type OriginRuneCategory,
  type OriginRuneQuality } from "@/lib/origin-runes";
import { getAssetPath } from "@/lib/path";
import { revealLocatedTarget } from "@/lib/locate-target";

const qualityOptions = [5, 4, 3] as const;
const inactiveFilter = "border-line bg-surface-3 text-foreground-secondary hover:border-line-strong hover:bg-surface-hover hover:text-foreground-strong";
const filterButton = "flex min-h-11 touch-manipulation items-center justify-center gap-1 rounded-control border px-2 py-2 text-sm font-medium transition-colors outline-none focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4 sm:gap-2 sm:px-3";

function RuneIcon({ path, quality }: { path: string; quality: OriginRuneQuality }) {
  const maskImage = `url("${getAssetPath(path)}")`;
  return <span aria-hidden="true"
    className={`block h-20 w-20 max-w-full shrink-0 bg-current ${qualityStyles[quality].text}`}
    style={{ maskImage, WebkitMaskImage: maskImage, maskSize: "contain", WebkitMaskSize: "contain",
      maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat", maskPosition: "center", WebkitMaskPosition: "center" }} />;
}

function RuneDescription({ description }: { description: string }) {
  return <span className="block space-y-1.5 [&_strong]:font-semibold [&_strong]:text-[#e2bd75]">
    {description.match(/[^。]+。?|。/g)?.map((sentence, index) =>
      <span key={index} className="block whitespace-pre-line">{renderInlineDescription(sentence)}</span>)}
  </span>;
}

function toggleSet<T>(current: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(current);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

function RuneDetails({ rune, tagNames, showOperation }: {
  rune: OriginRune;
  tagNames: Map<number, string>;
  showOperation: boolean;
}) {
  const quality = qualityStyles[rune.quality];
  const relations = getProviderRelationsForSource({ type: "origin-rune", id: rune.id });
  const chip = "inline-flex items-center rounded-badge border px-2 py-1 text-xs";
  return (
    <div className="min-w-0 bg-surface-2">
      <div className="flex items-center gap-2 border-b border-line-subtle bg-surface-3/40 px-4 py-3">
        <h2 className="min-w-0 flex-1 break-words text-sm font-semibold leading-6 text-foreground-strong">{rune.name}</h2>
      </div>
      <div className="px-4 py-3.5">
        <div className="mb-2 text-xs font-medium text-foreground-muted">强化效果</div>
        <div className="break-words text-sm leading-6 text-foreground-secondary">
          <RuneDescription description={rune.description} />
        </div>
      </div>
      <div className="border-t border-line-subtle px-4 py-3.5">
        <div className="mb-2.5 text-xs font-medium text-foreground-muted">强化属性</div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`${chip} font-medium ${quality.active}`}>{quality.label}品质</span>
          <span className={`${chip} border-line bg-surface-3/60 text-foreground-secondary`}>{rune.category === "special" ? "特殊强化" : "普通强化"}</span>
          {rune.tagIds.map((id) => <span key={id} className={`${chip} border-line bg-surface-3/60 text-foreground-secondary`}>{tagNames.get(id)}</span>)}
          {relations.length > 0 && <MultiplierBadges relations={relations} variant="catalog-compact" showOperation={showOperation}
            className="[&_a]:min-h-[26px]" />}
        </div>
      </div>
    </div>
  );
}

function RuneCard({ rune, tagNames, showOperation }: {
  rune: OriginRune;
  tagNames: Map<number, string>;
  showOperation: boolean;
}) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  const tooltipId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const quality = qualityStyles[rune.quality];
  const relations = getProviderRelationsForSource({ type: "origin-rune", id: rune.id });
  const hasMultipleFactors = new Set(relations.map((relation) => relation.factorId)).size > 1;

  const showPreview = () => setIsOpen(true);
  return <div id={`rune-${rune.id}`} className="relative min-w-0 scroll-mt-24 transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
    <Link ref={linkRef} href={getOriginRuneHref(rune.id)} prefetch={false} aria-describedby={isOpen ? tooltipId : undefined}
      onMouseEnter={() => { if (window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1024px)").matches) showPreview(); }}
      onMouseLeave={() => setIsOpen(false)}
      onFocus={(event) => { if (event.currentTarget.matches(":focus-visible") && window.matchMedia("(min-width: 1024px)").matches) showPreview(); }}
      onBlur={() => setIsOpen(false)}
      onKeyDown={(event) => { if (event.key === "Escape") setIsOpen(false); }}
      className={`group relative flex h-full w-full min-w-0 touch-manipulation flex-col items-center overflow-hidden rounded-card border-2 p-3 pb-4 text-left transition-colors duration-200 outline-none hover:brightness-110 focus-visible:[&_h3]:underline focus-visible:[&_h3]:decoration-2 focus-visible:[&_h3]:underline-offset-4 ${quality.border} ${quality.bg}`}>
      <span className="sr-only">{quality.label}品质，{rune.category === "special" ? "特殊强化" : "普通强化"}</span>
      <span className={`pointer-events-none absolute inset-x-0.5 top-0.5 flex-wrap gap-0.5 ${relations.length ? (hasMultipleFactors || rune.tagIds.length > 1 ? "hidden" : "hidden sm:flex") : "flex"}`}>
        {rune.tagIds.map((id) => <span key={id}
          className="rounded-badge border border-line-active bg-surface-active px-[3px] py-px text-[10px] font-medium leading-3 text-foreground-secondary">
          {tagNames.get(id)}
        </span>)}
      </span>
      <RuneIcon path={rune.icon} quality={rune.quality} />
      <h3 className="mt-2 w-full break-words text-center text-sm font-medium leading-tight text-foreground-strong">{rune.name}</h3>
    </Link>
    {relations.length > 0 && <MultiplierBadges relations={relations} variant="catalog-compact"
      showOperation={showOperation}
      className={`absolute top-1 z-10 [&_a]:min-h-5 [&_a]:min-w-0 [&_a]:justify-center [&_a]:py-0 [&_a]:text-center [&_a]:leading-3 [&_a_span]:break-all ${hasMultipleFactors
        ? "inset-x-1 flex-nowrap gap-0.5 [&_a]:flex-1 [&_a]:px-0.5 [&_a]:text-[9px]"
        : "right-1 max-w-[calc(100%-0.5rem)] justify-end [&_a]:px-1 [&_a]:text-[9px] sm:[&_a]:text-[10px]"}`} />}
    <HoverPreviewPanel open={isOpen} anchorRef={linkRef} id={tooltipId}>
      <RuneDetails rune={rune} tagNames={tagNames} showOperation={showOperation} />
    </HoverPreviewPanel>
  </div>;
}

export default function OriginRunesClient({ catalog, showOperation, onShowOperationChange }: {
  catalog: OriginRuneCatalog;
  showOperation: boolean;
  onShowOperationChange: (value: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [categories, setCategories] = useState<Set<OriginRuneCategory>>(new Set());
  const [qualities, setQualities] = useState<Set<OriginRuneQuality>>(new Set());
  const [tagIds, setTagIds] = useState<Set<number>>(new Set());
  const [showMobileTags, setShowMobileTags] = useState(false);
  const tagNames = useMemo(() => new Map(catalog.tags.map((tag) => [tag.id, tag.name])), [catalog.tags]);
  const filtered = useMemo(() => filterOriginRunes(catalog.runes, {
    query: deferredQuery, categories, qualities, tagIds,
  }), [catalog.runes, deferredQuery, categories, qualities, tagIds]);
  const hasFilters = Boolean(query || categories.size || qualities.size || tagIds.size);

  useEffect(() => {
    const focusLinkedRune = () => {
      const id = window.location.hash.match(/^#rune-(\d+)$/)?.[1];
      if (!id || !catalog.runes.some((rune) => rune.id === id)) return;
      window.requestAnimationFrame(() => revealLocatedTarget(`rune-${id}`));
    };
    focusLinkedRune();
    window.addEventListener("hashchange", focusLinkedRune);
    return () => window.removeEventListener("hashchange", focusLinkedRune);
  }, [catalog.runes]);

  const resetFilters = () => {
    setQuery(""); setCategories(new Set()); setQualities(new Set()); setTagIds(new Set());
  };

  return (
    <section id="runes" aria-label="强化图鉴" className="scroll-mt-6">
      <div className="mb-5 rounded-panel border border-line bg-surface-2 p-4">
        <div role="search" className="relative mb-6 max-w-xl">
          <label htmlFor="origin-rune-search" className="sr-only">搜索强化名称或 ID</label>
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-subtle" />
          <input id="origin-rune-search" type="search" value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索强化名称或 ID"
            className="min-h-11 w-full rounded-control border border-line-subtle bg-surface-inset py-2 pl-10 pr-11 text-base text-foreground outline-none transition-colors placeholder:text-foreground-subtle hover:border-line focus:border-line-active" />
          {query && <button type="button" onClick={() => setQuery("")} aria-label="清空搜索" title="清空搜索"
            className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-control text-foreground-muted outline-none hover:bg-surface-3 hover:text-foreground-strong focus-visible:bg-surface-active focus-visible:text-foreground-strong">
            <X aria-hidden="true" className="h-4 w-4" />
          </button>}
        </div>
        <div className="grid gap-x-6 gap-y-5 lg:grid-cols-2">
          <fieldset>
            <legend className="mb-3 text-base font-semibold text-foreground-secondary">强化分类</legend>
            <div className="grid max-w-md grid-cols-2 gap-2">
              {([{ id: "special", label: "特殊强化" }, { id: "normal", label: "普通强化" }] as const).map((item) =>
                <button key={item.id} type="button" aria-pressed={categories.has(item.id)}
                  onClick={() => setCategories(toggleSet(categories, item.id))}
                  className={`${filterButton} ${categories.has(item.id) ? "border-line-active bg-surface-active text-foreground-strong" : inactiveFilter}`}>
                  {item.label}
                </button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-3 text-base font-semibold text-foreground-secondary">强化品质</legend>
            <div className="grid max-w-md grid-cols-3 gap-2">
              {qualityOptions.map((quality) => <button key={quality} type="button" aria-pressed={qualities.has(quality)}
                onClick={() => setQualities(toggleSet(qualities, quality))}
                className={`${filterButton} ${qualities.has(quality) ? qualityStyles[quality].active : inactiveFilter}`}>
                <span aria-hidden="true" className={`h-3 w-3 shrink-0 ${qualityStyles[quality].dot}`} />
                <span className="whitespace-nowrap">{qualityStyles[quality].label}</span>
              </button>)}
            </div>
          </fieldset>
        </div>
        <fieldset className="mt-5">
          <legend className="mb-3 text-base font-semibold text-foreground-secondary">强化标签</legend>
          <button type="button" aria-expanded={showMobileTags} onClick={() => setShowMobileTags(!showMobileTags)}
            className="mb-2 flex min-h-11 w-full items-center justify-between border border-line bg-surface-3 px-3 text-sm text-foreground-secondary outline-none focus-visible:underline lg:hidden">
            {showMobileTags ? "收起标签" : "展开标签"}
            <ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform ${showMobileTags ? "rotate-180" : ""}`} />
          </button>
          <div className={`${showMobileTags ? "grid" : "hidden"} grid-cols-3 gap-2 sm:grid-cols-5 lg:grid lg:grid-cols-7`}>
            {catalog.tags.map((tag) => <button key={tag.id} type="button" aria-pressed={tagIds.has(tag.id)}
              onClick={() => setTagIds(toggleSet(tagIds, tag.id))}
              className={`${filterButton} min-w-0 px-2 ${tagIds.has(tag.id) ? "border-line-active bg-surface-active text-foreground-strong" : inactiveFilter}`}>
              <span className="min-w-0 break-words">{tag.name}</span>
            </button>)}
          </div>
        </fieldset>
        <fieldset className="mt-5">
          <legend className="mb-3 text-base font-semibold text-foreground-secondary">开发者选项</legend>
          <button type="button" aria-pressed={showOperation} onClick={() => onShowOperationChange(!showOperation)}
            className={`${filterButton} ${showOperation ? "border-line-active bg-surface-active text-foreground-strong" : inactiveFilter}`}>
            显示运算符
          </button>
        </fieldset>
      </div>
      <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-sm text-foreground-muted">共 {filtered.length} 项强化</p>
        {hasFilters && <button type="button" onClick={resetFilters}
          className="flex min-h-11 items-center gap-1.5 px-3 text-sm text-foreground-muted outline-none hover:text-foreground-strong focus-visible:underline">
          <RotateCcw aria-hidden="true" className="h-4 w-4" />重置筛选
        </button>}
      </div>
      {filtered.length ? <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
        {filtered.map((rune) => <RuneCard key={rune.id} rune={rune} tagNames={tagNames} showOperation={showOperation} />)}
      </div> : <div className="py-16 text-center text-foreground-muted">没有符合条件的强化</div>}
    </section>
  );
}
