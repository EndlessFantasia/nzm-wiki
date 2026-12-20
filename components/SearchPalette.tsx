"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronDown, History, Search, X } from "lucide-react";
import { getAssetPath } from "@/lib/path";
import { registerClientAction } from "@/lib/client-host";
import { usePresence } from "@/hooks/usePresence";
import { normalizeQuery, prepareSearchIndex, searchHint, searchIndex, type SearchItem } from "@/lib/search";

const HISTORY_KEY = "nzm-wiki:recent-searches";
const PAGE_SIZE = 40;

function readHistory(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((q) => typeof q === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}

// 默认显示的快捷入口（无搜索内容时显示）
const DEFAULT_ENTRIES = [
  { title: "武器图鉴", path: "/weapons", category: "导航" },
  { title: "插件图鉴", path: "/perks", category: "导航" },
  { title: "敌人图鉴", path: "/bosses", category: "导航" },
  { title: "靶场", path: "/enemies/lc/shooting-range", category: "导航" },
  { title: "塔防图鉴", path: "/tower-defense", category: "导航" },
  { title: "超限图鉴", path: "/overlimit", category: "导航" },
  { title: "灯塔保卫战图鉴", path: "/lighthouse", category: "导航" },
  { title: "原点图鉴", path: "/origin", category: "导航" },
  { title: "生存战图鉴", path: "/survival", category: "导航" },
  { title: "赛季天赋", path: "/season-talents", category: "导航" },
  { title: "游戏乘区", path: "/multiplier", category: "导航" },
  { title: "搭配攻略", path: "/builds", category: "导航" },
  { title: "攻略文章", path: "/posts", category: "导航" },
  { title: "战绩面板", path: "/records", category: "工具" },
].map((item) => ({ ...item, keywords: [], pinyin: [] }));

// 分类图标颜色
const categoryColors: Record<string, string> = {
  武器: "text-amber-400",
  特性: "text-purple-400",
  陷阱: "text-green-400",
  首领: "text-red-400",
  塔防敌人: "text-orange-400",
  卡牌: "text-blue-400",
  状态效果: "text-cyan-400",
  召唤物: "text-emerald-400",
  文章: "text-foreground-muted",
  搭配攻略: "text-amber-300",
  工具: "text-amber-400",
};

function highlightTitle(title: string, terms: string[]) {
  const lower = title.toLowerCase();
  const term = terms.find((word) => lower.includes(word));
  if (!term) return title;
  const start = lower.indexOf(term);
  const end = start + term.length;
  return (
    <>
      {title.slice(0, start)}
      <mark className="bg-transparent text-amber-300">{title.slice(start, end)}</mark>
      {title.slice(end)}
    </>
  );
}

export function SearchPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [index, setIndex] = useState<ReturnType<typeof prepareSearchIndex> | null>(null);
  const [failed, setFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const presence = usePresence(isOpen, "palette-panel-out");
  const router = useRouter();

  useEffect(() => {
    if (!isOpen || index || failed) return;
    const controller = new AbortController();
    fetch(getAssetPath("/search-index.json"), { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json();
      })
      .then((items: SearchItem[]) => {
        const paths = new Set(items.map((item) => item.path));
        const shortcuts = DEFAULT_ENTRIES.filter((item) => !paths.has(item.path));
        setIndex(prepareSearchIndex([...shortcuts, ...items]));
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [isOpen, index, failed]);

  const phrase = useMemo(() => normalizeQuery(query), [query]);
  const terms = phrase ? phrase.toLowerCase().split(" ") : [];
  const matches = useMemo(() => index ? searchIndex(index, phrase) : [], [index, phrase]);
  const counts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of matches) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return counts;
  }, [matches]);
  const results = useMemo(() => {
    if (!phrase) return DEFAULT_ENTRIES;
    return category ? matches.filter((item) => item.category === category) : matches;
  }, [phrase, matches, category]);
  const visible = results.slice(0, limit);

  const resetSelection = useCallback(() => {
    setSelectedIndex(0);
    setLimit(PAGE_SIZE);
    if (listRef.current) listRef.current.scrollTop = 0;
  }, []);

  const changeQuery = useCallback((value: string) => {
    setQuery(value);
    setCategory("");
    resetSelection();
  }, [resetSelection]);

  const toggle = useCallback(() => {
    if (!isOpen) {
      changeQuery("");
      setRecent(readHistory());
      setFailed(false);
    }
    setIsOpen(!isOpen);
  }, [isOpen, changeQuery]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "p") {
        event.preventDefault();
        if (!event.repeat) toggle();
      }
    };
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, [toggle]);

  useEffect(() => registerClientAction("openSearch", toggle), [toggle]);

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement;
    inputRef.current?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [isOpen]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${selectedIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  function saveHistory(next: string[]) {
    setRecent(next);
    try {
      if (next.length) localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      else localStorage.removeItem(HISTORY_KEY);
    } catch {
      // 禁用本地存储时仍可正常搜索和跳转。
    }
  }

  function navigateTo(item: SearchItem) {
    if (phrase) {
      const others = recent.filter((q) => q.toLowerCase() !== phrase.toLowerCase());
      saveHistory([phrase, ...others].slice(0, 6));
    }
    setIsOpen(false);
    router.push(item.path);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229 || !visible.length) return;
    if (event.key === "Enter") {
      event.preventDefault();
      navigateTo(visible[selectedIndex]);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = selectedIndex + (event.key === "ArrowDown" ? 1 : -1);
      if (next === limit && limit < results.length) setLimit(limit + PAGE_SIZE);
      setSelectedIndex(next < 0 ? visible.length - 1 : next % results.length);
    }
  }

  if (!presence.mounted) return null;

  return (
    <div
      data-state={presence.state}
      inert={!isOpen}
      onAnimationEnd={presence.onAnimationEnd}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing && event.keyCode !== 229) {
          event.preventDefault();
          setIsOpen(false);
        }
      }}
      className="palette fixed inset-0 z-[100] flex items-start justify-center px-3 pt-[6dvh] sm:pt-[12dvh]"
    >
      <div
        className="palette-backdrop absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={() => setIsOpen(false)}
      />
      <div
        role="dialog"
        aria-label="搜索资料"
        className="palette-panel relative flex max-h-[85dvh] w-full min-w-0 max-w-xl flex-col overflow-hidden rounded-panel border border-line bg-surface-2 shadow-2xl sm:max-h-[76dvh]"
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-line-subtle px-3 py-2 sm:gap-3 sm:px-4">
          <Search aria-hidden="true" className="size-5 shrink-0 text-foreground-muted" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="搜索资料"
            aria-expanded={true}
            aria-controls="search-results"
            aria-activedescendant={visible.length ? `search-result-${selectedIndex}` : undefined}
            value={query}
            onChange={(e) => changeQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="搜索资料，空格分隔多个关键词"
            className="h-10 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-foreground-subtle sm:text-sm"
            autoComplete="off"
            spellCheck={false}
          />
          {query && (
            <button
              aria-label="清空输入"
              onClick={() => { changeQuery(""); inputRef.current?.focus(); }}
              className="flex size-8 shrink-0 items-center justify-center rounded-control text-foreground-muted outline-none hover:text-foreground-strong focus-visible:bg-surface-active"
            >
              <X className="size-4" />
            </button>
          )}
          <button
            aria-label="关闭搜索"
            onClick={() => setIsOpen(false)}
            className="shrink-0 rounded-control px-2 py-1.5 text-sm text-foreground-muted outline-none hover:text-foreground-strong focus-visible:underline sm:bg-surface-3 sm:text-xs"
          >
            <span className="sm:hidden">取消</span>
            <span className="hidden sm:inline">Esc</span>
          </button>
        </div>

        {phrase && matches.length > 0 && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line-subtle px-4 py-2 text-xs text-foreground-muted">
            <span aria-live="polite">{results.length} 条结果</span>
            <div className="relative">
              <select
                aria-label="筛选分类"
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value);
                  resetSelection();
                  inputRef.current?.focus();
                }}
                className="max-w-[55vw] appearance-none rounded-control border border-line bg-surface-3 py-2 pr-8 pl-3 text-foreground-secondary outline-none hover:border-line-active focus-visible:underline"
              >
                <option value="">全部分类 ({matches.length})</option>
                {Array.from(counts, ([name, count]) => (
                  <option key={name} value={name}>{name === "特性" ? "插件" : name} ({count})</option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-2 right-2 size-4" />
            </div>
          </div>
        )}

        <div ref={listRef} className="max-h-[28rem] min-h-0 overflow-y-auto overscroll-contain p-2">
          {!phrase && recent.length > 0 && (
            <div className="mb-2 border-b border-line-subtle px-2 pb-3">
              <div className="mb-1 flex items-center justify-between text-xs text-foreground-muted">
                <span className="flex items-center gap-1.5"><History className="size-3.5" />最近搜索</span>
                <button
                  onClick={() => { saveHistory([]); inputRef.current?.focus(); }}
                  className="p-2 outline-none hover:text-foreground-strong focus-visible:underline"
                >
                  清空
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recent.map((value) => (
                  <button
                    key={value}
                    onClick={() => { changeQuery(value); inputRef.current?.focus(); }}
                    className="max-w-full truncate rounded-control bg-surface-3 px-3 py-2 text-xs text-foreground-secondary outline-none hover:bg-surface-hover focus-visible:underline"
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!phrase && <p className="px-2 py-1.5 text-xs text-foreground-muted">快捷入口</p>}
          {phrase && !results.length && (
            <div role="status" className="px-3 py-8 text-center text-sm text-foreground-muted">
              {failed ? (
                <>
                  搜索索引加载失败
                  <button
                    className="ml-3 text-foreground-secondary underline underline-offset-4"
                    onClick={() => { setFailed(false); inputRef.current?.focus(); }}
                  >
                    重试
                  </button>
                </>
              ) : !index ? "正在加载搜索索引…" : "没有匹配的结果，试试减少关键词"}
            </div>
          )}
          <div
            id="search-results"
            role="listbox"
            aria-label={phrase ? "搜索结果" : "快捷入口"}
            className={phrase ? "" : "grid grid-cols-2 gap-1"}
          >
            {visible.map((item, i) => {
              const context = searchHint(item, terms);
              return (
                <button
                  key={item.path}
                  role="option"
                  id={`search-result-${i}`}
                  aria-selected={i === selectedIndex}
                  tabIndex={-1}
                  data-index={i}
                  onClick={() => navigateTo(item)}
                  className={`flex w-full min-w-0 items-center gap-2 rounded-control px-2.5 py-3 text-left text-sm outline-none transition-colors focus-visible:underline sm:px-3 ${
                    i === selectedIndex
                      ? "bg-surface-3 text-foreground-strong"
                      : "text-foreground-secondary hover:bg-surface-3/60 hover:text-foreground-strong"
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{highlightTitle(item.title, terms)}</span>
                    {context && (
                      <span title={context} className="mt-0.5 block truncate text-xs text-foreground-muted">{context}</span>
                    )}
                  </span>
                  {phrase && (
                    <span className={`shrink-0 text-xs ${categoryColors[item.category] ?? "text-foreground-muted"}`}>
                      {item.category === "特性" ? "插件" : item.category}
                    </span>
                  )}
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-foreground-subtle" />
                </button>
              );
            })}
          </div>
          {limit < results.length && (
            <button
              onClick={() => setLimit(limit + PAGE_SIZE)}
              className="w-full rounded-control py-3 text-sm text-foreground-muted outline-none hover:bg-surface-3 hover:text-foreground-strong focus-visible:underline"
            >
              显示更多（{limit} / {results.length}）
            </button>
          )}
        </div>

        <div className="hidden shrink-0 items-center justify-between border-t border-line-subtle px-4 py-2.5 text-xs text-foreground-muted sm:flex">
          <span>↑ ↓ 选择　Enter 打开</span>
          <span>支持拼音及首字母</span>
        </div>
      </div>
    </div>
  );
}
