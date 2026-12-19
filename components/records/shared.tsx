import { createContext, useContext, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ChevronRight, Inbox, type LucideIcon, Swords } from "lucide-react";
import { getAssetPath } from "@/lib/path";
import type { Catalog, Equipment, Match } from "@/lib/records/model";
import type { Account, Library } from "@/lib/records/local";

export const tabs = {
  overview: "概览", history: "历史战绩", maps: "地图分布", day: "每日简报", settings: "设置",
};
export const sections = {
  ...tabs, accounts: "账号管理", data: "数据管理", plan: "配装计划", week: "战绩周报",
  drops: "掉落记录", activity: "活动日历", benefits: "签到与福利", theme: "主题设置",
  about: "关于战绩面板", welcome: "使用指南",
};
export type Section = keyof typeof sections;
type PanelState = {
  account: Account;
  demo: boolean;
  library: Library;
  catalog: Catalog;
  today: number;
  openMatch: (m: Match) => void;
  save: (next: Library, notice?: string) => Promise<boolean>;
  update: (change: Partial<Account>, notice?: string) => Promise<boolean>;
};
export const PanelContext = createContext<PanelState | null>(null);
export function usePanel() {
  const state = useContext(PanelContext);
  if (!state) throw new Error("战绩面板未初始化");
  return state;
}

export function More({ to, children }: { to: Section; children: ReactNode }) {
  return <a className="r-more" href={"#" + to}>{children}<ChevronRight size={15} /></a>;
}
export function Heading({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return <div className="r-heading"><h3><Icon size={18} />{title}</h3>{children}</div>;
}
export function Subpage({ from, page }: { from: keyof typeof tabs; page: Section }) {
  return <div className="r-subpage">
    <a href={"#" + from} aria-label={"返回" + tabs[from]}><ArrowLeft size={19} />{tabs[from]}</a>
    <h2>{sections[page]}</h2>
  </div>;
}
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="r-empty"><Inbox size={25} /><p>{children}</p>{action}</div>;
}
export function Metrics({ items }: { items: [string, ReactNode][] }) {
  return <dl className="r-metrics">{items.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
export function Choice({ label, value, options, onChange }: {
  label: string; value: string; options: string[]; onChange: (value: string) => void;
}) {
  return <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
    {options.map(v => <option key={v} value={v}>{v}</option>)}
  </select>;
}
export function Segments({ items, value, set, label }: {
  items: string[]; value: string; set: (value: string) => void; label: string;
}) {
  return <div className="r-segments" role="group" aria-label={label}>
    {items.map(item => <button key={item} aria-pressed={item === value} onClick={() => set(item)}>{item}</button>)}
  </div>;
}
export function Picture({ path, priority = false }: { path?: string | null; priority?: boolean }) {
  return path ? <Image src={getAssetPath(path)} alt="" fill sizes="100vw" priority={priority} /> : <Swords aria-hidden size={21} />;
}
export function Gear({ item, id }: { item?: Equipment; id: string }) {
  return item ? <Link className="r-gear" href={item.href}>
    <span><Picture path={item.icon} /></span>{item.name}
  </Link> : <span className="r-note">未收录 · {id}</span>;
}
export function Toggle({ label, checked, toggle }: { label: string; checked: boolean; toggle: () => void }) {
  return <button className="r-toggle" role="switch" aria-checked={checked} onClick={toggle}>{label}<i /></button>;
}
