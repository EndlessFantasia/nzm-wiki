"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { CatalogLink } from "@/components/CatalogLink";
import { DropLocations } from "@/components/DropLocations";
import { FadeInImage } from "@/components/FadeInImage";
import { ImageViewer } from "@/components/ImageViewer";
import { getAssetPath } from "@/lib/path";
import { appearanceKey, groupAppearances, itemGroup, type CatalogFilters, type CollectionItem } from "@/lib/collection-catalog";

const link = "text-accent-prose hover:underline focus-visible:underline focus-visible:outline-none";
const iconButton = "grid size-11 shrink-0 place-items-center rounded-control text-foreground-secondary hover:bg-surface-3 focus-visible:bg-surface-active focus-visible:outline-none";

function replaceItem(id?: string) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("item", id);
  else url.searchParams.delete("item");
  window.history.replaceState({ collectionDialog: window.history.state?.collectionDialog }, "", url);
}

function dismiss() {
  // 站内卡片有自己的历史记录，从搜索或分享链接直达时则留在当前图鉴。
  if (window.history.state?.collectionDialog) window.history.back();
  else replaceItem();
}

function Picture({ image, name, frame, onOpen }: { image: string; name: string; frame: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-label={`查看${name}大图`}
      className={`group relative block w-full cursor-zoom-in rounded-card bg-surface-inset focus-visible:bg-surface-active focus-visible:outline-none ${frame}`}>
      <FadeInImage src={getAssetPath(image)} fill alt={name} className="object-contain" sizes="(min-width: 768px) 460px, 90vw" />
      <Expand size={16} className="absolute right-2 bottom-2 text-foreground-muted group-hover:text-foreground group-focus-visible:text-accent" />
    </button>
  );
}

function DetailDialog({ item, list, variants, onFilter }: {
  item: CollectionItem; list: CollectionItem[]; variants: CollectionItem[];
  onFilter: (filters: Partial<CatalogFilters>) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [viewer, setViewer] = useState<number | null>(null);
  const index = list.findIndex(entry => appearanceKey(entry) === appearanceKey(item));
  const group = itemGroup(item);
  const forms = variants.filter(entry => appearanceKey(entry) === appearanceKey(item));
  const skinFrame = item.trap ? "h-32 sm:h-44 md:h-48" : "aspect-[8/3]";

  useLayoutEffect(() => {
    if (viewer !== null) return;
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, [viewer]);
  useEffect(() => {
    if (viewer !== null) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, [viewer]);
  useLayoutEffect(() => { content.current?.scrollTo(0, 0); }, [item.id]);

  function move(step: number) {
    replaceItem(list[(index + step + list.length) % list.length].id);
  }
  function filter(next: Partial<CatalogFilters>) {
    dismiss();
    onFilter(next);
  }

  if (viewer !== null) {
    const images = [{ src: item.image, alt: item.name }];
    if (item.baseImage) images.push({ src: item.baseImage, alt: `${group}原皮` });
    for (const other of variants) {
      if (other.id !== item.id) images.push({ src: other.image, alt: other.name });
    }
    return <ImageViewer images={images} initialIndex={viewer} onClose={() => setViewer(null)} />;
  }

  return (
    <dialog ref={dialog} aria-labelledby="collection-name"
      className="m-auto w-[min(56rem,calc(100%-1.5rem))] max-w-none overflow-hidden rounded-panel border border-line-strong bg-surface-2 text-foreground shadow-xl backdrop:bg-black/70"
      onCancel={event => { event.preventDefault(); dismiss(); }}
      onClick={event => { if (event.target === event.currentTarget) dismiss(); }}
      onKeyDown={event => {
        if (event.key === "ArrowLeft") move(-1);
        if (event.key === "ArrowRight") move(1);
      }}>
      <div className="flex max-h-[90dvh] flex-col">
        <div className="flex items-center border-b border-line px-2 py-1 sm:px-4">
          <p className="mr-auto pl-1 text-sm text-foreground-muted">{group} · {item.rarity}</p>
          {list.length > 1 && (
            <>
              <button className={iconButton} type="button" onClick={() => move(-1)} aria-label="上一件"><ChevronLeft size={19} /></button>
              <span className="text-xs text-foreground-muted tabular-nums">{index + 1} / {list.length}</span>
              <button className={iconButton} type="button" onClick={() => move(1)} aria-label="下一件"><ChevronRight size={19} /></button>
            </>
          )}
          <button className={iconButton} type="button" onClick={dismiss} aria-label="关闭详情"><X size={19} /></button>
        </div>
        <div ref={content} className="grid min-h-0 gap-5 overflow-y-auto overscroll-contain p-4 sm:p-6 md:grid-cols-2">
          <div className="min-w-0 space-y-3">
            <Picture image={item.image} name={item.name} onOpen={() => setViewer(0)} frame={item.character
              ? "h-[min(40dvh,25rem)] md:h-[min(65dvh,32rem)]" : item.baseImage ? skinFrame : "h-44 md:h-72"} />
            {item.baseImage && (
              <>
                <p className="text-xs text-foreground-muted">原皮 · {group}</p>
                <Picture image={item.baseImage} name={`${group}原皮`} onOpen={() => setViewer(1)} frame={skinFrame} />
              </>
            )}
          </div>
          <div className="min-w-0 space-y-4 text-sm leading-6 wrap-anywhere text-foreground-secondary">
            <div>
              <h2 id="collection-name" className="text-xl font-bold text-foreground-strong">{item.name}</h2>
              {!!item.tags?.length && <p className="mt-1 text-rarity-legendary">{item.tags.join(" · ")}</p>}
            </div>
            {variants.length > 1 && (
              <div className="flex flex-wrap gap-2" aria-label={forms.length > 1 ? "形态切换" : "同角色外观"}>
                {forms.length > 1 && <p className="w-full text-xs text-foreground-muted">形态切换</p>}
                {variants.map(v => (
                  <button key={v.id} aria-pressed={v.id === item.id} type="button" onClick={() => replaceItem(v.id)}
                    className="min-h-10 rounded-control border border-line bg-surface-3 px-3 text-xs hover:border-line-strong focus-visible:underline focus-visible:outline-none aria-pressed:border-line-active aria-pressed:bg-surface-active aria-pressed:text-accent">
                    {forms.length > 1 && forms.includes(v) ? (v.id === appearanceKey(v) ? "原形态" : v.name.match(/（(.+)）$/)?.[1] ?? v.name) : v.name}
                  </button>
                ))}
              </div>
            )}
            {item.description && <p className="whitespace-pre-line">{item.description}</p>}
            {!!item.access.length && (
              <section>
                <h3 className="mb-1 text-xs text-foreground-muted">获取途径</h3>
                {item.access.map(value => <p key={value}>{value}</p>)}
              </section>
            )}
            {!!item.sources?.length && (
              <section>
                <h3 className="mb-1 text-xs text-foreground-muted">掉落来源（地图 · 首领 · 难度）</h3>
                <DropLocations sources={item.sources} onMap={map => filter({ map })} />
              </section>
            )}
            {item.story && item.story !== item.description && (
              <section>
                <h3 className="mb-1 text-xs text-foreground-muted">背景故事</h3>
                <p className="whitespace-pre-line">{item.story}</p>
              </section>
            )}
            {(item.links.length > 0 || item.baseImage) && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-3">
                {item.links.map(({ href, label }) => (
                  <CatalogLink key={href} href={href} className={link}>{label} →</CatalogLink>
                ))}
                {item.baseImage && (
                  <button type="button" onClick={() => filter({ group })} className={link}>同{item.trap ? "陷阱" : "武器"}涂装 →</button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function CollectionDetail({ items, results, onFilter }: {
  items: CollectionItem[]; results: CollectionItem[]; onFilter: (filters: Partial<CatalogFilters>) => void;
}) {
  const id = useSearchParams().get("item");
  const item = id && items.find(entry => entry.id === id);
  if (!item) return null;
  const variants = item.character ? items.filter(entry => entry.character === item.character) : [];
  const activeResults = results.some(entry => appearanceKey(entry) === appearanceKey(item)) ? results : items;
  const list = item.character ? groupAppearances(items, activeResults).map(entry => entry.cover) : activeResults;
  return <DetailDialog item={item} list={list} variants={variants} onFilter={onFilter} />;
}
