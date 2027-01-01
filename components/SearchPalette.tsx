"use client";

import Link from "next/link";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Compass, FileText, History, Search, X } from "lucide-react";
import { fetchPublicJson, getAssetPath } from "@/lib/path";
import { navigateCurrentMode } from "@/lib/site-navigation";
import { registerClientAction } from "@/lib/client-host";
import { usePresence } from "@/hooks/usePresence";
import {
  getCategoryLabel,
  normalizeQuery,
  prepareSearchIndex,
  searchContextLine,
  searchIndex,
  splitHighlightSegments,
  type SearchItem,
} from "@/lib/search";

const HISTORY_KEY = "nzm-wiki:recent-searches";
const PAGE_SIZE = 40;

interface SearchScope {
  id: string;
  label: string;
  categories: readonly string[];
}

// 保持简洁无框 2 列排版，选中后限定在对应模块内搜索（不跳转页面）
const SEARCH_SCOPES: readonly SearchScope[] = [
  { id: "weapons", label: "武器图鉴", categories: ["武器"] },
  { id: "perks", label: "插件图鉴", categories: ["特性"] },
  { id: "enemies", label: "敌人图鉴", categories: ["首领", "猎场怪物", "塔防敌人", "敌人图鉴"] },
  { id: "characters", label: "角色图鉴", categories: ["角色"] },
  { id: "skins", label: "涂装图鉴", categories: ["武器涂装", "陷阱涂装"] },
  { id: "drops", label: "掉落物图鉴", categories: ["掉落物"] },
  { id: "tower-defense", label: "塔防图鉴", categories: ["陷阱", "塔防敌人"] },
  { id: "overlimit", label: "超限图鉴", categories: ["超限卡片", "超限图鉴"] },
  { id: "lighthouse", label: "灯塔保卫战", categories: ["灯塔保卫战"] },
  { id: "origin", label: "原点图鉴", categories: ["原点强化", "原点图鉴"] },
  { id: "survival", label: "生存战图鉴", categories: ["生存战图鉴"] },
  { id: "hunting-speedrun", label: "猎场竞速", categories: ["猎场竞速"] },
  { id: "time-hunt", label: "时空追猎", categories: ["时空追猎"] },
  { id: "season-talents", label: "赛季天赋", categories: ["赛季天赋"] },
  { id: "status-effects", label: "状态效果", categories: ["状态效果"] },
  { id: "summons", label: "召唤物", categories: ["召唤物"] },
  { id: "guides", label: "攻略文章", categories: ["文章", "攻略机制", "搭配攻略"] },
];

// 保留主页索引，输入关键词或拼音时仍可直接搜到对应图鉴页面
const PAGE_SHORTCUTS: SearchItem[] = [
  { title: "武器图鉴", path: "/weapons", category: "导航", keywords: ["武器", "枪械"], pinyin: ["wqtj", "wuqitujian", "wq", "wuqi"] },
  { title: "塔防武器图鉴", path: "/weapons?mode=td", category: "导航", keywords: ["塔防武器"], pinyin: ["tfwq", "tafangwuqi"] },
  { title: "插件图鉴", path: "/perks", category: "导航", keywords: ["插件", "特性"], pinyin: ["cjtj", "chajiantujian", "cj", "chajian"] },
  { title: "敌人图鉴", path: "/enemies", category: "导航", keywords: ["敌人", "怪物"], pinyin: ["drtj", "direntujian"] },
  { title: "猎场首领", path: "/bosses", category: "导航", keywords: ["首领", "Boss"], pinyin: ["sl", "shouling"] },
  { title: "靶场", path: "/enemies/lc/shooting-range", category: "导航", keywords: ["靶场", "假人"], pinyin: ["bc", "bachang"] },
  { title: "塔防图鉴", path: "/tower-defense", category: "导航", keywords: ["塔防", "陷阱"], pinyin: ["tftj", "tafangtujian", "tf", "tafang"] },
  { title: "超限图鉴", path: "/overlimit", category: "导航", keywords: ["超限", "超限猎场", "卡片"], pinyin: ["cxtj", "chaoxiantujian", "cx", "chaoxian"] },
  { title: "灯塔保卫战图鉴", path: "/lighthouse", category: "导航", keywords: ["灯塔", "灵笼"], pinyin: ["dtbwz", "dtbwztj", "dengtabaoweizhan", "dt", "dengta"] },
  { title: "原点图鉴", path: "/origin", category: "导航", keywords: ["原点", "强化", "词条"], pinyin: ["ydtj", "yuandiantujian", "yd", "yuandian"] },
  { title: "生存战图鉴", path: "/survival", category: "导航", keywords: ["生存战", "战术技能"], pinyin: ["scztj", "shengcunzhantujian", "scz", "shengcunzhan"] },
  { title: "赛季天赋", path: "/season-talents", category: "导航", keywords: ["赛季天赋", "天赋树"], pinyin: ["sjtf", "saijitianfu", "tfs", "tianfushu"] },
  { title: "游戏乘区", path: "/multiplier", category: "导航", keywords: ["乘区", "增伤", "稀释"], pinyin: ["yxcq", "youxichengqu", "cq", "chengqu"] },
  { title: "搭配攻略", path: "/builds", category: "导航", keywords: ["搭配", "配装", "build"], pinyin: ["dpgl", "dapeigonglue", "pz", "peizhuang"] },
  { title: "攻略文章", path: "/posts", category: "导航", keywords: ["文章", "攻略"], pinyin: ["glwz", "gongluewenzhang", "wz", "wenzhang"] },
  { title: "战绩面板", path: "/records", category: "工具", keywords: ["战绩", "配装计划"], pinyin: ["zjmb", "zhanjimianban", "zj", "zhanji"] },
];

function readHistory(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((q) => typeof q === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}

function isModifiedClick(event: React.MouseEvent) {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
}

function highlightTitle(title: string, terms: string[]) {
  const segments = splitHighlightSegments(title, terms);
  return segments.map((segment, index) =>
    segment.highlight ? (
      <mark key={index} className="bg-transparent font-semibold text-amber-300">
        {segment.text}
      </mark>
    ) : (
      <span key={index}>{segment.text}</span>
    ),
  );
}

export function SearchPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [scopeId, setScopeId] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [index, setIndex] = useState<ReturnType<typeof prepareSearchIndex> | null>(null);
  const [failed, setFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const scrollToSelectedRef = useRef(false);
  const presence = usePresence(isOpen, "palette-panel-out");
  const router = useRouter();

  useEffect(() => {
    if (!isOpen || index || failed) return;
    const controller = new AbortController();
    fetchPublicJson("/search-index.json", { signal: controller.signal })
      .then((items: SearchItem[]) => {
        const paths = new Set(items.map((item) => item.path));
        const shortcuts = PAGE_SHORTCUTS.filter((item) => !paths.has(item.path));
        setIndex(prepareSearchIndex([...shortcuts, ...items]));
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [isOpen, index, failed]);

  const phrase = useMemo(() => normalizeQuery(query), [query]);
  const terms = useMemo(() => (phrase ? phrase.toLowerCase().split(" ") : []), [phrase]);
  const activeScope = useMemo(
    () => SEARCH_SCOPES.find((scope) => scope.id === scopeId) ?? null,
    [scopeId],
  );
  const isShowingResults = Boolean(phrase || activeScope);

  const scopeTotals = useMemo(() => {
    const counts = new Map<string, number>();
    if (!index) return counts;
    const categoryTotals = new Map<string, number>();
    for (const doc of index.documents) {
      categoryTotals.set(doc.item.category, (categoryTotals.get(doc.item.category) ?? 0) + 1);
    }
    for (const scope of SEARCH_SCOPES) {
      let total = 0;
      for (const cat of scope.categories) total += categoryTotals.get(cat) ?? 0;
      counts.set(scope.id, total);
    }
    return counts;
  }, [index]);

  const allMatches = useMemo(() => {
    if (!index || !phrase) return [];
    return searchIndex(index, phrase);
  }, [index, phrase]);

  const matchedScopes = useMemo(() => {
    if (!phrase) return [];
    const categoryTotals = new Map<string, number>();
    for (const item of allMatches) {
      categoryTotals.set(item.category, (categoryTotals.get(item.category) ?? 0) + 1);
    }
    const list: Array<{ scope: SearchScope; count: number }> = [];
    for (const scope of SEARCH_SCOPES) {
      let count = 0;
      for (const cat of scope.categories) count += categoryTotals.get(cat) ?? 0;
      if (count > 0 || scope.id === scopeId) {
        list.push({ scope, count });
      }
    }
    return list.sort((a, b) => b.count - a.count);
  }, [phrase, allMatches, scopeId]);

  const results = useMemo(() => {
    if (!index) return [];
    if (phrase) {
      if (!activeScope) return allMatches;
      return allMatches.filter((item) => activeScope.categories.includes(item.category));
    }
    if (activeScope) {
      const order = activeScope.categories;
      return index.documents
        .filter((doc) => order.includes(doc.item.category))
        .map((doc) => doc.item)
        .sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
    }
    return [];
  }, [index, phrase, activeScope, allMatches]);

  const visible = results.slice(0, limit);
  const selectableCount = isShowingResults ? visible.length : SEARCH_SCOPES.length;

  const resetSelection = useCallback(() => {
    setSelectedIndex(0);
    setLimit(PAGE_SIZE);
    if (listRef.current) listRef.current.scrollTop = 0;
  }, []);

  const changeQuery = useCallback(
    (value: string) => {
      setQuery(value);
      resetSelection();
    },
    [resetSelection],
  );

  const selectScope = useCallback(
    (nextScopeId: string) => {
      setScopeId(nextScopeId);
      resetSelection();
      inputRef.current?.focus();
    },
    [resetSelection],
  );

  const clearSearch = useCallback(() => {
    setQuery("");
    setScopeId("");
    resetSelection();
    inputRef.current?.focus();
  }, [resetSelection]);

  const handleEscape = useCallback(() => {
    if (query) {
      changeQuery("");
      inputRef.current?.focus();
    } else if (scopeId) {
      selectScope("");
    } else {
      setIsOpen(false);
    }
  }, [query, scopeId, changeQuery, selectScope]);

  const toggle = useCallback(() => {
    if (!isOpen) {
      setScopeId("");
      setQuery("");
      setSelectedIndex(0);
      setLimit(PAGE_SIZE);
      setRecent(readHistory());
      setFailed(false);
    }
    setIsOpen(!isOpen);
  }, [isOpen]);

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
    if (!scrollToSelectedRef.current) return;
    scrollToSelectedRef.current = false;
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

  function commitHistory() {
    if (phrase) {
      const others = recent.filter((q) => q.toLowerCase() !== phrase.toLowerCase());
      saveHistory([phrase, ...others].slice(0, 6));
    }
  }

  function navigateTo(item: SearchItem, openInNewTab = false) {
    commitHistory();
    if (openInNewTab) {
      window.open(getAssetPath(item.path), "_blank", "noopener,noreferrer");
      return;
    }
    setIsOpen(false);
    if (!navigateCurrentMode(item.path)) router.push(item.path);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;

    if (event.key === "Tab" && phrase && matchedScopes.length > 1) {
      event.preventDefault();
      const order = ["", ...matchedScopes.map((entry) => entry.scope.id)];
      const currentIdx = order.indexOf(scopeId);
      const step = event.shiftKey ? -1 : 1;
      selectScope(order[(currentIdx + step + order.length) % order.length]);
      return;
    }

    if (event.key === "Backspace" && !query && scopeId) {
      event.preventDefault();
      selectScope("");
      return;
    }

    if (!selectableCount) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (!isShowingResults) {
        const scope = SEARCH_SCOPES[selectedIndex];
        if (scope) selectScope(scope.id);
      } else if (visible[selectedIndex]) {
        navigateTo(visible[selectedIndex], event.ctrlKey || event.metaKey);
      }
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const total = isShowingResults ? results.length : SEARCH_SCOPES.length;
      const next = selectedIndex + (event.key === "ArrowDown" ? 1 : -1);
      if (isShowingResults && next === limit && limit < results.length) {
        setLimit(limit + PAGE_SIZE);
      }
      scrollToSelectedRef.current = true;
      setSelectedIndex(next < 0 ? selectableCount - 1 : next % total);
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
          handleEscape();
        }
      }}
      className="palette fixed inset-0 z-[100] flex items-start justify-center px-3 pt-[6dvh] sm:pt-[11dvh]"
    >
      <div
        className="palette-backdrop absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={() => setIsOpen(false)}
      />
      <div
        role="dialog"
        aria-label="搜索资料"
        className="palette-panel relative flex max-h-[85dvh] w-full min-w-0 max-w-xl flex-col overflow-hidden rounded-panel border border-line bg-surface-2 shadow-2xl sm:max-h-[78dvh]"
      >
        {/* 搜索输入栏 */}
        <div className="flex shrink-0 items-center gap-2 border-b border-line-subtle px-3.5 py-2.5 sm:gap-2.5 sm:px-4">
          <Search aria-hidden="true" className="size-4 shrink-0 text-foreground-muted" />
          {activeScope && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-control border border-line-active bg-surface-active py-0.5 pr-1 pl-2 text-xs font-medium text-foreground-strong">
              <span>{activeScope.label}</span>
              <button
                type="button"
                aria-label={`退出${activeScope.label}范围`}
                onClick={() => selectScope("")}
                className="flex size-4 items-center justify-center rounded-badge text-foreground-muted outline-none hover:bg-surface-hover hover:text-foreground-strong focus-visible:bg-surface-active"
              >
                <X className="size-3" />
              </button>
            </span>
          )}
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="搜索资料"
            aria-expanded={true}
            aria-controls="search-results"
            aria-activedescendant={selectableCount ? `search-result-${selectedIndex}` : undefined}
            value={query}
            onChange={(e) => changeQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              activeScope
                ? `在「${activeScope.label}」中搜索…`
                : "搜索资料，空格分隔多个关键词"
            }
            className="h-9 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-foreground-subtle sm:text-sm"
            autoComplete="off"
            spellCheck={false}
          />
          {(query || scopeId) && (
            <button
              type="button"
              aria-label="清空搜索"
              title="清空搜索"
              onClick={clearSearch}
              className="flex size-7 shrink-0 items-center justify-center rounded-control text-foreground-muted outline-none hover:bg-surface-3 hover:text-foreground-strong focus-visible:bg-surface-active"
            >
              <X className="size-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="关闭搜索"
            onClick={() => setIsOpen(false)}
            className="shrink-0 rounded-control px-2 py-1 text-sm text-foreground-muted outline-none hover:text-foreground-strong focus-visible:underline sm:border sm:border-line sm:bg-surface-3 sm:text-[11px]"
          >
            <span className="sm:hidden">取消</span>
            <span className="hidden sm:inline">Esc</span>
          </button>
        </div>

        {/* 搜索命中多范围时按需展示极简筛选条 */}
        {phrase && matchedScopes.length > 1 && (
          <div
            role="group"
            aria-label="按范围筛选"
            className="flex shrink-0 flex-wrap items-center gap-1 border-b border-line-subtle px-3.5 py-2 text-xs sm:px-4"
          >
            <button
              type="button"
              aria-pressed={scopeId === ""}
              onClick={() => selectScope("")}
              className={`rounded-control px-2.5 py-1 transition-colors outline-none focus-visible:underline ${
                scopeId === ""
                  ? "bg-surface-active font-medium text-foreground-strong"
                  : "text-foreground-muted hover:bg-surface-3 hover:text-foreground-strong"
              }`}
            >
              全部 <span className="tabular-nums opacity-70">{allMatches.length}</span>
            </button>
            {matchedScopes.map(({ scope, count }) => {
              const active = scopeId === scope.id;
              return (
                <button
                  key={scope.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectScope(active ? "" : scope.id)}
                  className={`rounded-control px-2.5 py-1 transition-colors outline-none focus-visible:underline ${
                    active
                      ? "bg-surface-active font-medium text-foreground-strong"
                      : "text-foreground-muted hover:bg-surface-3 hover:text-foreground-strong"
                  }`}
                >
                  {scope.label} <span className="tabular-nums opacity-70">{count}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* 主内容区 */}
        <div
          ref={listRef}
          className="palette-scroll max-h-[28rem] min-h-0 overflow-y-auto overscroll-contain p-2"
        >
          {!isShowingResults ? (
            <>
              {recent.length > 0 && (
                <div className="mb-2 border-b border-line-subtle px-2 pb-3">
                  <div className="mb-1 flex items-center justify-between text-xs text-foreground-muted">
                    <span className="flex items-center gap-1.5">
                      <History aria-hidden="true" className="size-3.5" />
                      <span>最近搜索</span>
                    </span>
                    <button
                      type="button"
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
                        type="button"
                        onClick={() => {
                          setScopeId("");
                          changeQuery(value);
                          inputRef.current?.focus();
                        }}
                        className="max-w-full truncate rounded-control bg-surface-3 px-3 py-2 text-xs text-foreground-secondary outline-none hover:bg-surface-hover hover:text-foreground-strong focus-visible:underline"
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <p className="px-2 py-1.5 text-xs text-foreground-muted">在指定范围中搜索</p>
              <div
                id="search-results"
                role="listbox"
                aria-label="在指定范围中搜索"
                className="grid grid-cols-2 gap-1"
              >
                {SEARCH_SCOPES.map((scope, i) => {
                  const count = scopeTotals.get(scope.id);
                  const isSelected = i === selectedIndex;
                  return (
                    <button
                      key={scope.id}
                      type="button"
                      role="option"
                      id={`search-result-${i}`}
                      aria-selected={isSelected}
                      tabIndex={-1}
                      data-index={i}
                      onMouseEnter={() => setSelectedIndex(i)}
                      onClick={() => selectScope(scope.id)}
                      className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-control px-3 py-2.5 text-left text-sm transition-colors outline-none focus-visible:underline ${
                        isSelected
                          ? "bg-surface-3 text-foreground-strong"
                          : "text-foreground hover:bg-surface-3/60 hover:text-foreground-strong"
                      }`}
                    >
                      <span className="truncate font-medium">{scope.label}</span>
                      {count !== undefined && (
                        <span className="shrink-0 text-xs tabular-nums text-foreground-subtle">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          ) : !results.length ? (
            <div role="status" className="px-3 py-10 text-center text-sm text-foreground-muted">
              {failed ? (
                <>
                  搜索索引加载失败
                  <button
                    type="button"
                    className="ml-3 text-foreground-secondary underline underline-offset-4"
                    onClick={() => { setFailed(false); inputRef.current?.focus(); }}
                  >
                    重试
                  </button>
                </>
              ) : !index ? (
                "正在加载搜索索引…"
              ) : activeScope ? (
                <>
                  「{activeScope.label}」下无匹配结果
                  {allMatches.length > 0 && (
                    <button
                      type="button"
                      className="ml-3 text-foreground-secondary underline underline-offset-4"
                      onClick={() => selectScope("")}
                    >
                      查看全站 {allMatches.length} 条
                    </button>
                  )}
                </>
              ) : (
                "没有匹配的结果，试试减少关键词"
              )}
            </div>
          ) : (
            <>
              <div
                id="search-results"
                role="listbox"
                aria-label="搜索结果"
                className="space-y-0.5"
              >
                {visible.map((item, i) => {
                  const context = searchContextLine(item, terms);
                  const isSelected = i === selectedIndex;
                  const showCategory = !activeScope || activeScope.categories.length > 1;
                  return (
                    <Link
                      key={item.path}
                      href={item.path}
                      onNavigate={event => { if (navigateCurrentMode(item.path)) event.preventDefault(); }}
                      role="option"
                      id={`search-result-${i}`}
                      aria-selected={isSelected}
                      tabIndex={-1}
                      data-index={i}
                      onMouseEnter={() => setSelectedIndex(i)}
                      onClick={(event) => {
                        commitHistory();
                        if (!isModifiedClick(event)) {
                          setIsOpen(false);
                        }
                      }}
                      className={`group flex w-full min-w-0 items-center gap-3 rounded-control px-2.5 py-2 text-left text-sm outline-none transition-colors focus-visible:underline ${
                        isSelected
                          ? "bg-surface-3 text-foreground-strong"
                          : "text-foreground-secondary hover:bg-surface-3/60 hover:text-foreground-strong"
                      }`}
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-control border border-line-subtle bg-surface-inset">
                        {item.icon ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={getAssetPath(item.icon)}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="size-full object-contain p-0.5"
                          />
                        ) : item.category === "导航" || item.category === "工具" ? (
                          <Compass aria-hidden="true" className="size-4 text-foreground-subtle" />
                        ) : (
                          <FileText aria-hidden="true" className="size-4 text-foreground-subtle" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {highlightTitle(item.title, terms)}
                        </span>
                        {context && (
                          <span
                            title={context}
                            className="mt-0.5 block truncate text-xs text-foreground-muted"
                          >
                            {context}
                          </span>
                        )}
                      </span>
                      {showCategory && (
                        <span className="shrink-0 text-[11px] text-foreground-subtle">
                          {getCategoryLabel(item.category)}
                        </span>
                      )}
                      <ArrowRight
                        aria-hidden="true"
                        className={`size-3.5 shrink-0 transition-opacity ${
                          isSelected
                            ? "text-foreground-muted opacity-100"
                            : "text-foreground-faint opacity-0 group-hover:opacity-100"
                        }`}
                      />
                    </Link>
                  );
                })}
              </div>
              {limit < results.length && (
                <button
                  type="button"
                  onClick={() => setLimit(limit + PAGE_SIZE)}
                  className="mt-1 w-full rounded-control py-2.5 text-xs text-foreground-muted outline-none hover:bg-surface-3 hover:text-foreground-strong focus-visible:underline"
                >
                  显示更多（{limit} / {results.length}）
                </button>
              )}
            </>
          )}
        </div>

        {/* 底部快捷键栏 */}
        <div className="hidden shrink-0 items-center justify-between border-t border-line-subtle px-4 py-2 text-[11px] text-foreground-subtle sm:flex">
          <span>
            {isShowingResults
              ? "Esc 返回　↑ ↓ 选择　Enter 打开　Ctrl+点击新标签"
              : "↑ ↓ 选择　Enter 进入　Esc 关闭"}
          </span>
          <span>支持拼音及首字母</span>
        </div>
      </div>
    </div>
  );
}
