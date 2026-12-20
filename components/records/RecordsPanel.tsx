"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import {
  Check, ChevronDown, Database, Eye, EyeOff, FileChartColumn, History as HistoryIcon,
  Import, LayoutDashboard, Map as MapIcon, RefreshCw, Settings2, ShieldCheck, UsersRound,
} from "lucide-react";
import { dateTime, dayNumber, type Catalog, type Match } from "@/lib/records/model";
import { account as createAccount, isLegacyVault, openLibrary, readLibrary, sealCredential, StaleLibraryError, writeLibrary, type Account, type Library } from "@/lib/records/local";
import { cloudAccountPatch } from "@/lib/records/cloud-sync";
import { canQuery, checkCloudDevices, pullCloudAccount, pushCloudAccount, queryAccount, queryCollections, queryDashboard, queryGoldenDrops, queryOfficial, sessionFor, setCloudSyncSetting } from "@/lib/records/sync";
import { retainMatches } from "@/lib/records/archive";
import { mergeOfficialStats } from "@/lib/records/official";
import type { AccountExtras } from "@/lib/records/extras";
import { QueryError } from "@/lib/records/query";
import { PanelContext, sections, Segments, Subpage, tabs, type ExtrasLoadState, type Section, type TabKey } from "./shared";
import { Daily, Overview, Weekly } from "./Reports";
import { ActivityList, DropLog, OfficialAvatar } from "./ExtrasViews";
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
  drops: DropLog,
  activities: ActivityList,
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
  settings: Settings2,
};

const parents: Partial<Record<Section, TabKey>> = {
  week: "overview",
  activities: "overview",
  drops: "maps",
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

const SETUP_REGIONS = ["QQ 区", "微信区", "其他区服"] as const;

function AccountSetup({
  library,
  save,
}: {
  library: Library;
  save: (next: Library | ((current: Library) => Library | undefined), notice?: string) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [region, setRegion] = useState("QQ 区");
  const [cookie, setCookie] = useState("");
  const [showCookie, setShowCookie] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const online = canQuery();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const alias = name.trim();
    const raw = cookie.trim();
    if (!alias) return setStatus("请先填写账号备注。");
    if (online && !raw) return setStatus("在线同步需要填写小程序 Cookie。");
    setBusy(true);
    setStatus("");
    try {
      const next = createAccount(crypto.randomUUID(), alias, region);
      if (raw) {
        const session = online ? await sessionFor(next, raw) : { cookie: raw };
        next.vault = await sealCredential(session.cookie, next.id);
      }
      const ok = await save({ ...library, accounts: [...library.accounts, next], active: next.id }, "已登录并进入战绩面板");
      if (!ok) setStatus("本地档案保存失败，请检查浏览器存储权限后重试。");
    } catch (error) {
      setStatus(error instanceof QueryError ? error.message : "登录信息保存失败，请检查 Cookie 内容。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="records r-auth-stage" data-accent="amber" data-theme="dark">
      <section className="r-auth-card" aria-label="登录战绩面板">
        <header className="r-auth-head">
          <h1>登录战绩面板</h1>
          <p>{online ? "绑定小程序 Cookie 同步个人战绩与地图收集品" : "创建本地档案以导入和管理个人战绩"}</p>
        </header>

        <form className="r-auth-form" autoComplete="off" onSubmit={(event) => void submit(event)}>
          <div className="r-auth-field">
            <span className="r-auth-label">游戏区服</span>
            <div className="r-auth-segments">
              <Segments label="选择游戏区服" items={SETUP_REGIONS} value={region} set={setRegion} />
            </div>
          </div>

          <div className="r-auth-field">
            <label htmlFor="r-setup-name" className="r-auth-label">账号备注</label>
            <input
              id="r-setup-name"
              type="text"
              maxLength={24}
              placeholder="例如：QQ 大号"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          {online && (
            <div className="r-auth-field">
              <label htmlFor="r-setup-cookie" className="r-auth-label">小程序 Cookie</label>
              <div className="r-auth-secret">
                <input
                  id="r-setup-cookie"
                  type={showCookie ? "text" : "password"}
                  required
                  maxLength={16384}
                  placeholder="粘贴完整小程序 Cookie"
                  value={cookie}
                  onChange={(event) => setCookie(event.target.value)}
                />
                <button
                  type="button"
                  className="r-auth-eye"
                  aria-label={showCookie ? "隐藏 Cookie" : "显示 Cookie"}
                  onClick={() => setShowCookie((v) => !v)}
                >
                  {showCookie ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          )}

          {status && <p className="r-alert r-auth-alert" role="alert">{status}</p>}

          <button type="submit" className="r-primary r-auth-submit" disabled={busy}>
            {busy ? "正在验证并登录…" : online ? "进入战绩面板" : "创建本地档案"}
          </button>
        </form>

        <footer className="r-auth-foot">
          凭证仅在当前浏览器本地加密存储，不上传至第三方。
        </footer>
      </section>
    </div>
  );
}

export default function RecordsPanel({ catalog }: { catalog: Catalog }) {
  const page = useSyncExternalStore(watchHash, currentPage, () => "overview" as const);
  const parent = parents[page] ?? null;
  const Page = pages[page];

  const [library, setLibrary] = useState<Library>();
  const [today, setToday] = useState(0);
  const [match, setMatch] = useState<Match>();
  const [error, setError] = useState("");
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [storageRetry, setStorageRetry] = useState(0);
  const [message, setMessage] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [cloudError, setCloudError] = useState("");
  const [cloudPrompt, setCloudPrompt] = useState(false);
  const [paused, setPaused] = useState(false);
  const [officialError, setOfficialError] = useState("");
  const [extrasState, setExtrasState] = useState<ExtrasLoadState>({
    collectionsLoading: false,
    collectionsError: "",
    dropsLoading: false,
    dropsError: "",
  });
  const [collectionsReq, setCollectionsReq] = useState(0);
  const [dropsReq, setDropsReq] = useState(0);
  const [refreshId, setRefreshId] = useState(0);
  const refresh = () => setRefreshId((value) => value + 1);
  const refreshCollections = useCallback(() => setCollectionsReq((value) => value + 1), []);
  const refreshDrops = useCallback(() => setDropsReq((value) => value + 1), []);

  const db = useRef<IDBDatabase | null>(null);
  const writes = useRef(Promise.resolve());
  const lastSaved = useRef<Library | undefined>(undefined);
  const menuRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const cloudPromptAccount = useRef("");

  useEffect(() => {
    let disposed = false;
    const now = Math.floor(Date.now() / 1000);
    async function load() {
      try {
        const connection = await openLibrary();
        if (disposed) return connection.close();
        db.current = connection;
        const result = await readLibrary(connection);
        if (!disposed) {
          setStorageUnavailable(false);
          setLibrary(result);
        }
      } catch {
        if (disposed) return;
        db.current?.close();
        db.current = null;
        setError("无法访问浏览器本地数据库，当前只可预览。请允许此站点存储数据后刷新。");
        setStorageUnavailable(true);
        setLibrary(undefined);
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
  }, [catalog, storageRetry]);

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
  }, [page, parent, ready, library?.prefs.scale, library?.prefs.theme]);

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

  function savedAccount(id: string) {
    return (lastSaved.current ?? library)?.accounts.find((item) => item.id === id);
  }

  const account = library?.accounts.find((a) => a.id === library.active) ?? library?.accounts[0];
  const queryEnabled = canQuery();
  const legacy = isLegacyVault(account?.vault);
  const autoSync = !paused && queryEnabled && account?.id !== "demo" && !!account?.vault && !legacy;
  const online = autoSync && !!account?.sync && !syncing && !syncError;
  const togglePause = () => setPaused(v => !v);
  const setPrefs = (prefs: Partial<Library["prefs"]>) =>
    save(current => ({ ...current, prefs: { ...current.prefs, ...prefs } }));

  function update(change: Partial<Account>, notice?: string, source?: Account) {
    return save(current => {
      const active = current.accounts.find(a => a.id === current.active);
      if (!active || active.id !== account?.id) return;
      if (source && (active.id !== source.id || active.vault !== source.vault ||
        active.region !== source.region || (change.matches && active.matches !== source.matches) ||
        active.sync !== source.sync)) return;
      const matches = change.sync && change.matches
        ? retainMatches({ ...active, matches: change.matches }, current.prefs.retentionMonths, change.sync.at)
        : change.matches ?? active.matches;
      return {
        ...current,
        accounts: current.accounts.map(a => a === active ? { ...a, ...change, matches } : a),
      };
    }, notice);
  }

  function mergeExtras(patch: Partial<AccountExtras>, source: Account) {
    return save(current => {
      const active = current.accounts.find(a => a.id === current.active);
      if (!active || active.id !== source.id || active.vault !== source.vault ||
        active.region !== source.region || active.sync !== source.sync) return;
      return {
        ...current,
        accounts: current.accounts.map(a =>
          a === active ? { ...a, extras: { ...a.extras, ...patch } } : a,
        ),
      };
    });
  }

  async function enableCloudSync() {
    if (!account) return;
    const current = savedAccount(account.id) ?? account;
    setCloudError("");
    try {
      const changed = await setCloudSyncSetting(current, true, AbortSignal.timeout(60000));
      let target = changed.account;
      const pulled = await pullCloudAccount(target, AbortSignal.timeout(60000));
      if (pulled.error) throw pulled.error;
      if (pulled.changed) {
        if (!await update(cloudAccountPatch(pulled.account), "", current)) return;
        target = pulled.account;
      }
      const pushed = await pushCloudAccount(target, AbortSignal.timeout(60000));
      if (await update(cloudAccountPatch(pushed.account), "已开启云端战绩同步")) setCloudPrompt(false);
    } catch (error) {
      setCloudError(error instanceof QueryError ? error.message : "云端同步暂时不可用，已保留本地数据。");
    }
  }

  async function dismissCloudPrompt() {
    if (!account) return;
    const current = savedAccount(account.id) ?? account;
    const cloud = {
      revision: current.cloud?.revision ?? 0,
      updatedAt: current.cloud?.updatedAt ?? null,
      dismissedAt: Math.floor(Date.now() / 1000),
    };
    if (await update({ cloud }, "已保持本地优先")) setCloudPrompt(false);
  }

  const currentMatch = match && account?.matches.find(m => m.roomId === match.roomId);
  const details = useDetailQueue(
    account, autoSync && !syncing, syncError, page === "history", currentMatch,
    (matches, source) => update({ matches }, "", source),
  );

  // 网络请求期间可能发生收藏、导入、清空或账号切换。只把结果写到仍匹配的最新档案。
  const finishSync = useEffectEvent(async (source: Account, result: Awaited<ReturnType<typeof queryAccount>>, signal: AbortSignal, syncEnabled: boolean) => {
    const { prefetch, ...change } = result;
    const added = change.matches.length - source.matches.length;
    const saved = await update(change, added > 0 ? `已同步，新增 ${added} 场` : "战绩已更新", source);
    if (!saved || signal.aborted) return;
    const latest = savedAccount(source.id);
    if (latest && syncEnabled) {
      try {
        const pushed = await pushCloudAccount(latest, AbortSignal.any([signal, AbortSignal.timeout(60000)]));
        if (signal.aborted) return;
        const cloudSaved = await update(cloudAccountPatch(pushed.account), "", latest);
        if (cloudSaved) setCloudError("");
      } catch (error) {
        if (!signal.aborted) {
          if (error instanceof QueryError) setCloudError(error.message);
          else setCloudError("云端战绩暂时不可用，已保留本地数据。");
        }
      }
    }
    details.start(change.sync, prefetch);
  });

  const startSync = useEffectEvent(async (signal: AbortSignal) => {
    setSyncError("");
    setCloudError("");
    setOfficialError("");
    setSyncing(autoSync);
    if (!account || !autoSync) return;
    if (cloudPromptAccount.current !== account.id) {
      cloudPromptAccount.current = account.id;
      setCloudPrompt(false);
    }
    try {
      const now = Math.floor(Date.now() / 1000);
      const status = await checkCloudDevices(account, signal);
      const cloudEnabled = !status.error && status.syncEnabled;
      if (!status.error) {
        const dismissedAt = account.cloud?.dismissedAt ?? 0;
        if (status.deviceCount >= 2 && !status.syncEnabled &&
            (!dismissedAt || now - dismissedAt >= 7 * 86400)) {
          setCloudPrompt(true);
        }
      } else {
        setCloudError(status.error.message);
      }
      let target = savedAccount(account.id) ?? account;
      if (cloudEnabled) {
        const pulled = await pullCloudAccount(target, signal);
        if (pulled.error) setCloudError(pulled.error.message);
        if (pulled.changed) {
          const saved = await update(cloudAccountPatch(pulled.account), "", target);
          if (!saved) return;
          target = savedAccount(account.id) ?? pulled.account;
        }
      }
      const change = await queryAccount(target, signal);
      if (!signal.aborted) await finishSync(target, change, signal, cloudEnabled);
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
  }, [account?.id, account?.vault, refreshId, paused]);

  const minutes = library?.prefs.refreshMinutes;
  useEffect(() => {
    if (!minutes || !autoSync || syncing || syncError) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setRefreshId(n => n + 1);
    }, minutes * 60000);
    return () => window.clearInterval(timer);
  }, [minutes, autoSync, syncing, syncError, account?.id]);

  // 地图与今日机甲独立请求，单独失败时保留上次缓存，不阻塞历史列表。
  const loadStats = useEffectEvent(async (signal: AbortSignal) => {
    if (!account || !online) return;
    try {
      const result = await queryOfficial(account, signal);
      if (signal.aborted || result.action !== "stats") return;
      await update({ official: mergeOfficialStats(account.official, result.stats) }, "", account);
      if (!signal.aborted) setOfficialError(result.stats.missing.length ? "部分官方统计暂不可用，已保留缓存和本地记录。" : "");
    } catch (err) {
      if (!signal.aborted) setOfficialError(err instanceof QueryError ? err.message : "官方统计暂不可用");
    }
  });
  useEffect(() => {
    if (!online) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => void loadStats(controller.signal), 150);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [online, account?.sync, account?.vault, today]);

  // 官方名片、首胜宝箱、活动日历与地图收集品独立并发拉取，互不阻塞且各自保留缓存。
  const runCollections = useEffectEvent(async (signal: AbortSignal) => {
    if (!account || !online) return;
    const target = account;
    setExtrasState((prev) => ({ ...prev, collectionsLoading: true, collectionsError: "" }));
    try {
      const patch = await queryCollections(target, signal);
      if (signal.aborted) return;
      await mergeExtras(patch, target);
    } catch (err) {
      if (!signal.aborted) {
        setExtrasState((prev) => ({
          ...prev,
          collectionsError: err instanceof QueryError ? err.message : "收集品暂不可用",
        }));
      }
    } finally {
      if (!signal.aborted) setExtrasState((prev) => ({ ...prev, collectionsLoading: false }));
    }
  });

  const runDrops = useEffectEvent(async (signal: AbortSignal) => {
    if (!account || !online) return;
    const target = account;
    setExtrasState((prev) => ({ ...prev, dropsLoading: true, dropsError: "" }));
    try {
      const patch = await queryGoldenDrops(target, signal);
      if (signal.aborted) return;
      await mergeExtras(patch, target);
    } catch (err) {
      if (!signal.aborted) {
        setExtrasState((prev) => ({
          ...prev,
          dropsError: err instanceof QueryError ? err.message : "掉落记录暂不可用",
        }));
      }
    } finally {
      if (!signal.aborted) setExtrasState((prev) => ({ ...prev, dropsLoading: false }));
    }
  });

  const loadExtras = useEffectEvent(async (signal: AbortSignal) => {
    if (!account || !online) return;
    const target = account;
    const dashTask = queryDashboard(target, signal)
      .then((patch) => (signal.aborted ? false : mergeExtras(patch, target)))
      .catch(() => false);
    const colTask = runCollections(signal);
    const dropTask = runDrops(signal);
    await Promise.all([dashTask, colTask, dropTask]);
  });

  useEffect(() => {
    if (!online) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => void loadExtras(controller.signal), 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [online, account?.sync, account?.vault, today]);

  useEffect(() => {
    if (!collectionsReq) return;
    const controller = new AbortController();
    void runCollections(controller.signal);
    return () => controller.abort();
  }, [collectionsReq]);

  useEffect(() => {
    if (!dropsReq) return;
    const controller = new AbortController();
    void runDrops(controller.signal);
    return () => controller.abort();
  }, [dropsReq]);

  if (storageUnavailable) {
    return (
      <div className="records" data-accent="amber" data-theme="dark">
        <section className="r-card r-stack" style={{ maxWidth: 720, margin: "64px auto" }}>
          <h2>本地战绩存储暂时不可用</h2>
          <p className="r-note">账号数据没有被自动删除。请关闭其他同一地址的战绩面板标签页，确认浏览器允许此站点使用本地存储后重试。不要清除站点数据。</p>
          <div className="r-wrap">
            <button type="button" className="r-primary" onClick={() => {
              setError("");
              setStorageUnavailable(false);
              setStorageRetry(value => value + 1);
            }}>重试读取本地档案</button>
            <span className="r-note">当前地址：{typeof window === "undefined" ? "" : window.location.origin}</span>
          </div>
          {error && <p className="r-alert" role="alert">{error}</p>}
        </section>
      </div>
    );
  }
  if (!library) return <div className="r-loading" role="status">正在读取本地战绩档案…</div>;
  if (!account) return <AccountSetup library={library} save={save} />;

  const demo = account.id === "demo";
  const hideAccount = library.prefs.hideAccount;
  const officialProfile = hideAccount ? undefined : account.extras?.profile;
  const displayName = hideAccount ? "我的账号" : officialProfile?.nickname || account.name;

  return (
    <PanelContext.Provider
      value={{
        account,
        demo,
        library,
        catalog,
        today,
        syncing,
        paused, togglePause, officialError, extrasState, refreshCollections, refreshDrops, online, setPrefs,
        details,
        refresh,
        openMatch: setMatch,
        save,
        update,
      }}
    >
      <div className="records" data-accent={library.prefs.accent} data-dense={library.prefs.dense}
        data-theme={library.prefs.theme} style={{ zoom: library.prefs.scale / 100, "--r-scale": library.prefs.scale / 100 } as React.CSSProperties}>
        <header className="r-topbar">
          <div className="r-brand">
            <h1>战绩面板</h1>
            {demo ? (
              <span className="r-badge" data-tone="accent">演示数据</span>
            ) : paused ? (
              <span className="r-sync-pill" data-state="paused">
                <i aria-hidden="true" />
                已暂停联网
              </span>
            ) : syncing ? (
              <span className="r-sync-pill" data-state="syncing">
                <i aria-hidden="true" />
                正在同步…
              </span>
            ) : autoSync && account.sync ? (
              <span className="r-sync-pill r-mono" data-state="ready">
                <i aria-hidden="true" />
                已同步 · {dateTime(account.sync.at)}
              </span>
            ) : null}
          </div>

          <div className="r-wrap">
            {paused ? (
              <button type="button" className="r-btn" onClick={togglePause}>继续同步</button>
            ) : autoSync ? (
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
                <OfficialAvatar url={officialProfile?.avatarUrl} label={displayName} size={24} radius={7} />
                <span className="r-account-name">{displayName}</span>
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
                    const itemProfile = hideAccount ? undefined : item.extras?.profile;
                    const itemTitle = hideAccount
                      ? item.id === "demo" ? "演示账号" : "本地账号"
                      : itemProfile?.nickname || item.name;
                    const itemLevel = itemProfile?.seasonLevel ?? 0;
                    const showAlias = !hideAccount && itemProfile?.nickname && itemProfile.nickname !== item.name;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        className="r-popover-item"
                        aria-current={active ? "true" : undefined}
                        onClick={async () => {
                          setMenuOpen(false);
                          if (!active) await save(current => ({ ...current, active: item.id }), `已切换至 ${itemTitle}`);
                        }}
                      >
                        <OfficialAvatar url={itemProfile?.avatarUrl} label={itemTitle} size={26} radius={7} />
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <b style={{ display: "block", fontSize: 13 }}>
                            {itemTitle}
                            {itemLevel > 0 && (
                              <span className="r-mono" style={{ marginLeft: 6, fontSize: 11, color: "var(--r-accent)" }}>
                                LV.{itemLevel}
                              </span>
                            )}
                          </b>
                          <small>
                            {showAlias ? `${item.name} · ` : ""}{item.region} · {item.matches.length} 场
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
        {autoSync && cloudPrompt && <div className="r-banner r-wrap" role="status">
          <span>检测到同一账号正在多个设备使用。开启云同步后，战绩会在设备间保持一致。</span>
          <button type="button" className="r-primary" onClick={() => void enableCloudSync()}>开启云同步</button>
          <button type="button" className="r-btn" onClick={() => void dismissCloudPrompt()}>暂不</button>
        </div>}
        {autoSync && cloudError && !syncError && <div className="r-alert r-wrap" role="status">
          <span>{cloudError}</span>
          <button type="button" className="r-more" disabled={syncing} onClick={refresh}>重试云端同步</button>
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
        {demo && ["history", "maps", "drops", "activities", "day", "week", "plan"].includes(page) && (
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
