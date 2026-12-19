import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ChevronRight, Inbox, Swords, type LucideIcon } from "lucide-react";
import { getAssetPath } from "@/lib/path";
import type { Catalog, Equipment, Match } from "@/lib/records/model";
import type { Account, Library } from "@/lib/records/local";
import type { DetailQueue } from "./useDetailQueue";

export const tabs = {
  overview: "概览",
  history: "历史战绩",
  maps: "地图分布",
  day: "每日简报",
  settings: "设置",
} as const;

export const sections = {
  ...tabs,
  plan: "配装计划",
  week: "战绩周报",
  drops: "掉落记录",
  activities: "活动日历",
  accounts: "账号与凭证",
  data: "导入与导出",
  theme: "外观设置",
  welcome: "使用指南",
  about: "关于战绩面板",
} as const;

export type TabKey = keyof typeof tabs;
export type Section = keyof typeof sections;

export type ExtrasLoadState = {
  collectionsLoading: boolean;
  collectionsError: string;
  dropsLoading: boolean;
  dropsError: string;
};

type PanelState = {
  account: Account;
  demo: boolean;
  library: Library;
  catalog: Catalog;
  today: number;
  syncing: boolean;
  paused: boolean;
  togglePause: () => void;
  officialError: string;
  extrasState: ExtrasLoadState;
  refreshCollections: () => void;
  refreshDrops: () => void;
  online: boolean;
  setPrefs: (prefs: Partial<Library["prefs"]>) => Promise<boolean>;
  details: DetailQueue;
  refresh: () => void;
  openMatch: (m: Match) => void;
  save: (next: Library | ((current: Library) => Library | undefined), notice?: string) => Promise<boolean>;
  update: (change: Partial<Account>, notice?: string, source?: Account) => Promise<boolean>;
};

export const PanelContext = createContext<PanelState | null>(null);

export function usePanel() {
  const state = useContext(PanelContext);
  if (!state) throw new Error("战绩面板未初始化");
  return state;
}

export function More({ to, children }: { to: Section; children: ReactNode }) {
  return (
    <a className="r-more" href={`#${to}`}>
      {children}
      <ChevronRight size={14} />
    </a>
  );
}

export function Heading({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="r-heading">
      <h3>
        <Icon size={17} />
        {title}
      </h3>
      {children}
    </div>
  );
}

export function Subpage({ from, page }: { from: TabKey; page: Section }) {
  return (
    <div className="r-subpage">
      <a href={`#${from}`} aria-label={`返回${tabs[from]}`}>
        <ArrowLeft size={16} />
        {tabs[from]}
      </a>
      <h2>{sections[page]}</h2>
    </div>
  );
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="r-empty">
      <Inbox size={26} />
      <p>{children}</p>
      {action}
    </div>
  );
}

export interface MetricItem {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "accent" | "win" | "loss";
}

export function Metrics({
  items,
  columns = 4,
}: {
  items: readonly (MetricItem | [string, ReactNode])[];
  columns?: 2 | 3 | 4;
}) {
  return (
    <dl className="r-metrics" style={{ "--cols": columns } as CSSProperties}>
      {items.map((item) => {
        const entry = Array.isArray(item) ? { label: item[0], value: item[1] } : item;
        return (
          <div className="r-metric" key={entry.label} data-tone={entry.tone}>
            <dt>{entry.label}</dt>
            <dd className="r-mono">{entry.value}</dd>
            {entry.sub && <small>{entry.sub}</small>}
          </div>
        );
      })}
    </dl>
  );
}

export function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((v) => (
        <option key={v} value={v}>
          {v}
        </option>
      ))}
    </select>
  );
}

export function Segments({
  items,
  value,
  set,
  label,
}: {
  items: readonly string[];
  value: string;
  set: (value: string) => void;
  label: string;
}) {
  return (
    <div className="r-segments" role="group" aria-label={label}>
      {items.map((item) => (
        <button key={item} type="button" aria-pressed={item === value} onClick={() => set(item)}>
          {item}
        </button>
      ))}
    </div>
  );
}

export function Picture({
  path,
  priority = false,
  sizes = "(max-width: 768px) 100vw, 480px",
}: {
  path?: string | null;
  priority?: boolean;
  sizes?: string;
}) {
  return path ? (
    <Image src={getAssetPath(path)} alt="" fill sizes={sizes} priority={priority} />
  ) : (
    <Swords aria-hidden size={20} />
  );
}

export function Gear({ item, id }: { item?: Equipment; id: string }) {
  return item ? (
    <Link className="r-gear" href={item.href}>
      <span className="r-gear-icon">
        <Picture path={item.icon} sizes="48px" />
      </span>
      <span>{item.name}</span>
    </Link>
  ) : (
    <span className="r-badge">未收录 · {id}</span>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  toggle,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  toggle: () => void;
}) {
  return (
    <button type="button" className="r-toggle" role="switch" aria-checked={checked} onClick={toggle}>
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <i />
    </button>
  );
}
