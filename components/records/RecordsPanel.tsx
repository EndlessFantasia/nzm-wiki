"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import {
  Check, ChevronDown, Database, FileChartColumn, History as HistoryIcon,
  Import, Layers3, LayoutDashboard, Map as MapIcon, RefreshCw, Settings2, ShieldCheck, UsersRound,
} from "lucide-react";
import { dayNumber, type Catalog, type Match } from "@/lib/records/model";
import { defaults, isLegacyVault, makeDemo, openLibrary, readLibrary, StaleLibraryError, writeLibrary, type Account, type Library } from "@/lib/records/local";
import { canQuery, queryAccount } from "@/lib/records/sync";
import { QueryError } from "@/lib/records/query";
import { PanelContext, sections, Subpage, tabs, type Section, type TabKey } from "./shared";
import { Daily, Overview, Weekly } from "./Reports";
import { History, MatchDialog } from "./Matches";
import { useDetailQueue } from "./useDetailQueue";
import { MapCatalog, Plan } from "./Play";
import { About, Accounts, Data, Settings, Theme, Welcome } from "./Settings";
import "./records.css";

const pages: Record<Section, () => React.JSX.Element> = {
  overview: Overview,
  history: History,
  maps: MapCatalog,
  day: Daily,
  plan: Plan,
  settings: Settings,
  week: Weekly,
  accounts: Accounts,
  data: Data,
  theme: Theme,
  welcome: Welcome,
  about: About,
};

const tabIcons: Record<TabKey, typeof LayoutDashboard> = {
  overview: LayoutDashboard,
  history: HistoryIcon,
  maps: MapIcon,
  day: FileChartColumn,
  plan: Layers3,
  settings: Settings2,
};

const parents: Partial<Record<Section, TabKey>> = {
  week: "overview",
  accounts: "settings",
  data: "settings",
  theme: "settings",
  welcome: "settings",
  about: "settings",
};

const tabKeys = Object.keys(tabs) as TabKey[];

function watchHash(change: () => void) {
  function navigate() {
    window.scrollTo({ top: 0, behavior: "instant" });
    change();
  }
  window.addEventListener("hashchange", navigate);
  return () => window.removeEventListener("hashchange", navigate);
}

function currentPage(): Section {
  const hash = window.location.hash.slice(1);
  if (/^day\/\d{4}-\d{2}-\d{2}$/.test(hash)) return "day";
  return Object.hasOwn(sections, hash) ? (hash as Section) : "overview";
}

export default function RecordsPanel({ catalog }: { catalog: Catalog }) {
  const page = useSyncExternalStore(watchHash, currentPage, () => "overview" as const);
  const parent = parents[page] ?? null;
  const Page = pages[page];

  const [library, setLibrary] = useState<Library>();
  const [today, setToday] = useState(0);
  const [match, setMatch] = useState<Match>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [refreshId, setRefreshId] = useState(0);
  const refresh = () => setRefreshId((value) => value + 1);

  const db = useRef<IDBDatabase | null>(null);
  const writes = useRef(Promise.resolve());
  const lastSaved = useRef<Library | undefined>(undefined);
  const menuRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let disposed = false;
    const now = Math.floor(Date.now() / 1000);
    const demo = makeDemo(catalog, now);
    async function load() {
      try {
        const connection = await openLibrary();
        if (disposed) return connection.close();
        db.current = connection;
        const result = await readLibrary(connection, demo);
        if (!disposed) setLibrary(result);
      } catch {
        if (disposed) return;
        db.current?.close();
        db.current = null;
        setError("无法访问浏览器本地数据库，当前只可预览。请允许此站点存储数据后刷新。");
        setLibrary({ accounts: [demo], prefs: defaults, active: demo.id });
      }
      if (!disposed) setToday(dayNumber(now));
    }
    void load();
    const timer = setInterval(() => setToday(dayNumber(Date.now() / 1000)), 60000);
    const onHash = () => {
      setMatch(undefined);
      setMenuOpen(false);
    };
    window.addEventListener("hashchange", onHash);
    return () => {
      disposed = true;
      clearInterval(timer);
      window.removeEventListener("hashchange", onHash);
      db.current?.close();
      db.current = null;
    };
  }, [catalog]);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const ready = Boolean(library);
  useEffect(() => {
    if (!ready) return;
    const activeTab = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    activeTab?.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "instant" });
  }, [page, parent, ready]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 3200);
    return () => clearTimeout(timer);
  }, [message]);

  // 同一标签页内串行写入。收藏和后台补查可能同时完成，排到时再把各自的字段合并到最新档案。
  function save(next: Library | ((current: Library) => Library | undefined), notice = "") {
    const task = writes.current.then(async () => {
      const current = lastSaved.current ?? library;
      if (!db.current || !current) return false;
      try {
        const value = typeof next === "function" ? next(current) : next;
        if (!value) return false;
        const saved = await writeLibrary(db.current, value);
        lastSaved.current = saved;
        setLibrary(saved);
        setError("");
        if (notice) setMessage(notice);
        return true;
      } catch (reason) {
        setError(
          reason instanceof StaleLibraryError
            ? "其他标签页已修改战绩面板，本次修改未写入。请刷新后重试。"
            : "写入本地数据库失败，修改未保存。请检查站点存储权限和剩余空间。",
        );
        return false;
      }
    });
    writes.current = task.then(() => undefined);
    return task;
  }

  const account = library?.accounts.find((a) => a.id === library.active) ?? library?.accounts[0];
  const queryEnabled = canQuery();
  const legacy = isLegacyVault(account?.vault);
  const autoSync = queryEnabled && account?.id !== "demo" && !!account?.vault && !legacy;

  function update(change: Partial<Account>, notice?: string, source?: Account) {
    return save(current => {
      const active = current.accounts.find(a => a.id === current.active);
      if (!active || active.id !== account?.id) return;
      if (source && (active.id !== source.id || active.vault !== source.vault ||
        active.region !== source.region || active.matches !== source.matches || active.sync !== source.sync)) return;
      return {
        ...current,
        accounts: current.accounts.map(a => a === active ? { ...a, ...change } : a),
      };
    }, notice);
  }

  const currentMatch = match && account?.matches.find(m => m.roomId === match.roomId);
  const details = useDetailQueue(
    account, autoSync && !syncing, syncError, page === "history", currentMatch,
    (matches, source) => update({ matches }, "", source),
  );

  // 网络请求期间可能发生收藏、导入、清空或账号切换。只把结果写到仍匹配的最新档案。
  const finishSync = useEffectEvent(async (source: Account, result: Awaited<ReturnType<typeof queryAccount>>) => {
    const { prefetch, ...change } = result;
    const added = change.matches.length - source.matches.length;
    const saved = await update(change, added > 0 ? `已同步，新增 ${added} 场` : "战绩已更新", source);
    if (saved) details.start(change.sync, prefetch);
  });

  const startSync = useEffectEvent(async (signal: AbortSignal) => {
    setSyncError("");
    setSyncing(autoSync);
    if (!account || !autoSync) return;
    try {
      const change = await queryAccount(account, signal);
      if (!signal.aborted) await finishSync(account, change);
    } catch (err) {
      if (!signal.aborted) setSyncError(err instanceof QueryError ? err.message : "同步失败，已保留本地战绩。");
    } finally {
      if (!signal.aborted) setSyncing(false);
    }
  });

  // 账号和密文在普通本地编辑时保持不变。切换面板内分页或写回战绩不会再次发起同步。
  useEffect(() => {
    const controller = new AbortController();
    // 先展示本地缓存，快速切换账号或开发模式重复挂载时撤销尚未开始的请求。
    const timer = window.setTimeout(() => void startSync(controller.signal), 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [account?.id, account?.vault, refreshId]);

  if (!library || !account) return <div className="r-loading" role="status">正在读取本地战绩档案…</div>;

  const demo = account.id === "demo";
  const displayName = library.prefs.hideAccount ? "我的账号" : account.name;
  const regionTag = demo ? "演示" : account.region;

  return (
    <PanelContext.Provider
      value={{
        account,
        demo,
        library,
        catalog,
        today,
        syncing,
        details,
        refresh,
        openMatch: setMatch,
        save,
        update,
      }}
    >
      <div className="records" data-accent={library.prefs.accent} data-dense={library.prefs.dense}>
        <header className="r-topbar">
          <div className="r-brand">
            <h1>战绩面板</h1>
            {demo && <span className="r-badge" data-tone="accent">演示数据</span>}
          </div>

          <div className="r-wrap">
            {autoSync ? (
              <button type="button" className="r-btn" onClick={refresh} disabled={syncing}>
                <RefreshCw size={15} />
                {syncing ? "同步中…" : "刷新战绩"}
              </button>
            ) : queryEnabled && (
              <a href="#accounts" className="r-btn">
                <RefreshCw size={15} />
                {legacy ? "迁移凭证" : "在线同步"}
              </a>
            )}
            <a href="#data" className="r-btn">
              <Import size={15} />
              导入战绩
            </a>

            <div className="r-account-wrap" ref={menuRef}>
              <button
                type="button"
                className="r-account-pill"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="切换或管理账号"
                onClick={() => setMenuOpen((v) => !v)}
              >
                <span className="r-account-avatar" aria-hidden="true">
                  {displayName.slice(0, 1)}
                </span>
                <span className="r-account-name">{displayName}</span>
                {regionTag && regionTag !== displayName && (
                  <span className="r-account-region">{regionTag}</span>
                )}
                <ChevronDown size={14} />
              </button>

              {menuOpen && (
                <div className="r-popover" role="menu">
                  <div className="r-popover-head">
                    <span>切换本地账号</span>
                    <span>{library.accounts.length} 个</span>
                  </div>
                  {library.accounts.map((item) => {
                    const active = item.id === account.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        className="r-popover-item"
                        aria-current={active ? "true" : undefined}
                        onClick={async () => {
                          setMenuOpen(false);
                          if (!active) await save(current => ({ ...current, active: item.id }), `已切换至 ${item.name}`);
                        }}
                      >
                        <span className="r-account-avatar" aria-hidden="true">
                          {item.name.slice(0, 1)}
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <b style={{ display: "block", fontSize: 13 }}>{item.name}</b>
                          <small>
                            {item.region} · {item.matches.length} 场
                          </small>
                        </span>
                        {active && <Check size={15} style={{ color: "var(--r-accent)" }} />}
                      </button>
                    );
                  })}
                  <div className="r-popover-foot">
                    <a href="#accounts" className="r-btn" onClick={() => setMenuOpen(false)}>
                      <UsersRound size={14} />
                      账号管理
                    </a>
                    <a href="#data" className="r-btn" onClick={() => setMenuOpen(false)}>
                      <Database size={14} />
                      导入导出
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <nav ref={navRef} aria-label="战绩模块导航" className="r-nav">
          {tabKeys.map((id) => {
            const Icon = tabIcons[id];
            const active = (parent ?? page) === id;
            return (
              <a key={id} href={`#${id}`} aria-current={active ? "page" : undefined}>
                <Icon size={16} />
                {tabs[id]}
              </a>
            );
          })}
        </nav>

        {queryEnabled && legacy && page !== "accounts" && (
          <div className="r-banner">
            <span>旧凭证需要迁移一次，之后打开面板会自动同步。</span>
            <a href="#accounts" className="r-more">迁移或更新凭证</a>
          </div>
        )}
        {autoSync && syncError && <div className="r-alert r-wrap" role="alert">
          <span>{syncError}</span>
          <button type="button" className="r-more" disabled={syncing} onClick={refresh}>重试</button>
          {page !== "accounts" && <a className="r-more" href="#accounts">账号管理</a>}
        </div>}
        {error && (
          <p className="r-alert" role="alert">
            {error}
          </p>
        )}
        {message && (
          <div className="r-toast" role="status">
            <ShieldCheck size={17} />
            {message}
          </div>
        )}
        {parent && <Subpage page={page} from={parent} />}
        {demo && ["history", "maps", "day", "week", "plan"].includes(page) && (
          <div className="r-banner">
            <span>当前为示例数据</span>
            <a href="#data" className="r-more">
              导入我的战绩
            </a>
          </div>
        )}

        <div key={account.id}>
          <Page />
        </div>

        <footer className="r-foot">
          <span className="r-row">
            <ShieldCheck size={14} />
            仅保存在当前浏览器 · 北京时间
          </span>
          <div className="r-row">
            <a href="#week">战绩周报</a>
            <span aria-hidden="true">·</span>
            <a href="#welcome">使用指南</a>
            <span aria-hidden="true">·</span>
            <a href="#about">关于与致谢</a>
          </div>
        </footer>

        {currentMatch && (
          <MatchDialog
            match={currentMatch}
            close={() => {
              details.cancel?.();
              setMatch(undefined);
            }}
          />
        )}
      </div>
    </PanelContext.Provider>
  );
}
