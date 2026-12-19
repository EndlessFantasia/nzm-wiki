"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ChartNoAxesCombined, ChevronDown, CircleUserRound, FileChartColumn, History as HistoryIcon,
  Import, LayoutDashboard, Map as MapIcon, RefreshCw, Settings2, ShieldCheck,
} from "lucide-react";
import { dayNumber, type Catalog, type Match } from "@/lib/records/model";
import { defaults, makeDemo, openLibrary, readLibrary, StaleLibraryError, writeLibrary, type Library } from "@/lib/records/local";
import { canQuery } from "@/lib/records/sync";
import { PanelContext, sections, tabs, Subpage, type Section } from "./shared";
import { Overview, Daily, Weekly } from "./Reports";
import { History, MatchDialog } from "./Matches";
import { MapCatalog, Drops, Activities, Benefits, Plan } from "./Play";
import { Accounts, Data, Settings, Theme, About, Welcome } from "./Settings";
import "./records.css";

const pages = {
  overview: Overview, history: History, day: Daily, maps: MapCatalog, settings: Settings,
  week: Weekly, drops: Drops, activity: Activities, benefits: Benefits, plan: Plan,
  accounts: Accounts, data: Data, theme: Theme, about: About, welcome: Welcome,
};
const icons = { overview: LayoutDashboard, history: HistoryIcon, maps: MapIcon, day: FileChartColumn, settings: Settings2 };
const parents = {
  accounts: "settings", data: "settings", plan: "overview", week: "overview", drops: "maps",
  activity: "overview", benefits: "overview", theme: "settings", about: "settings", welcome: "overview",
} as const;
const tabKeys = Object.keys(tabs) as (keyof typeof tabs)[];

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
  return Object.hasOwn(sections, hash) ? hash as Section : "overview";
}

export default function RecordsPanel({ catalog }: { catalog: Catalog }) {
  const page = useSyncExternalStore(watchHash, currentPage, () => "overview" as const);
  const parent = Object.hasOwn(parents, page) ? parents[page as keyof typeof parents] : null;
  const Page = pages[page];
  const [library, setLibrary] = useState<Library>();
  const [today, setToday] = useState(0);
  const [match, setMatch] = useState<Match>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const db = useRef<IDBDatabase | null>(null);
  const busy = useRef(false);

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
    const close = () => setMatch(undefined);
    window.addEventListener("hashchange", close);
    return () => {
      disposed = true;
      clearInterval(timer);
      window.removeEventListener("hashchange", close);
      db.current?.close();
      db.current = null;
    };
  }, [catalog]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 3200);
    return () => clearTimeout(timer);
  }, [message]);

  async function save(next: Library, notice = "") {
    if (!db.current || busy.current) return false;
    busy.current = true;
    try {
      setLibrary(await writeLibrary(db.current, next));
      setError("");
      setMessage(notice);
      return true;
    } catch (reason) {
      setError(reason instanceof StaleLibraryError
        ? "其他标签页已修改战绩面板，本次修改未写入。请刷新后重试。"
        : "写入本地数据库失败，修改未保存。请检查站点存储权限和剩余空间。");
      return false;
    } finally {
      busy.current = false;
    }
  }

  if (!library) return <div className="r-loading" role="status">正在读取本地战绩…</div>;
  const account = library.accounts.find(a => a.id === library.active) ?? library.accounts[0];
  const demo = account.id === "demo";
  return <PanelContext.Provider value={{
    account, demo, library, catalog, today, openMatch: setMatch, save,
    update: (change, notice) => save({
      ...library, accounts: library.accounts.map(a => a.id === account.id ? { ...a, ...change } : a),
    }, notice),
  }}>
    <div className="records" data-accent={library.prefs.accent} data-dense={library.prefs.dense}>
      <header className="r-header">
        <h1><ChartNoAxesCombined size={25} />战绩面板</h1>
        <div className="r-row">
          {canQuery() ? <a href="#accounts" className="r-btn"><RefreshCw size={16} />查询战绩</a> :
            <a href="#data" className="r-btn"><Import size={16} />导入战绩</a>}
          <a className="r-user" href="#accounts" aria-label="账号管理">
            <CircleUserRound size={21} /><span>{library.prefs.hideAccount ? "账号" : demo ? "演示账号" : account.name}</span><ChevronDown size={15} />
          </a>
        </div>
      </header>
      <nav aria-label="战绩导航" className="r-tabs">
        {tabKeys.map(id => {
          const Icon = icons[id];
          return <a href={"#" + id} key={id} aria-current={(parent ?? page) === id ? "page" : undefined}>
            <Icon size={17} />{tabs[id]}
          </a>;
        })}
      </nav>
      {error && <p className="r-alert" role="alert">{error}</p>}
      {message && <div className="r-toast" role="status"><ShieldCheck size={17} />{message}</div>}
      {parent && <Subpage page={page} from={parent} />}
      {demo && !["overview", "settings", "theme", "data", "welcome", "about", "accounts"].includes(page) &&
        <div className="r-preview">演示数据<a href="#data">导入我的战绩</a></div>}
      <div key={account.id} className="r-content"><Page /></div>
      <footer className="r-foot"><span><ShieldCheck size={15} />仅保存在本浏览器 · 北京时间</span><a href="#welcome">使用指南</a></footer>
      {match && <MatchDialog match={account.matches.find(m => m.roomId === match.roomId) ?? match} close={() => setMatch(undefined)} />}
    </div>
  </PanelContext.Provider>;
}
